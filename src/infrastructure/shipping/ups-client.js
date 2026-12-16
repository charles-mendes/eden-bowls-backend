const { randomUUID } = require('crypto');
const { fetchJson } = require('../http/fetch-json');
const { HttpError } = require('../../core/http-error');

const SERVICE_LABELS = {
  '03': 'UPS Ground',
  '02': 'UPS 2nd Day Air',
  '01': 'UPS Next Day Air',
  '12': 'UPS 3 Day Select',
  '13': 'UPS Next Day Air Saver',
  '14': 'UPS Next Day Air Early',
  '59': 'UPS 2nd Day Air A.M.',
  '11': 'UPS Standard'
};

// Pickup Creation and Pickup Cancel share the version of the Shipping API (v2409).
const PICKUP_VERSION = 'v2409';

const UPS_BASE_URLS = Object.freeze({
  cie: 'https://wwwcie.ups.com',
  production: 'https://onlinetools.ups.com'
});

// Dry ice by ground inside the 48 contiguous states is not regulated, and UPS handles it as any other Ground
// package; UPS also does not offer Ground for a package that declares dry ice. So the DryIce option goes only
// with air services. A shipment to or from Alaska, Hawaii, Puerto Rico (and the other territories) or Avalon, CA
// moves as air, so there the dry ice is always declared and Ground is not offered (dry-ice-ground).
const GROUND_SERVICE_CODES = new Set(['03']);
const AIR_ONLY_STATES = new Set(['AK', 'HI', 'PR', 'VI', 'GU', 'AS', 'MP']);
const AIR_ONLY_ZIP3 = new Set(['006', '007', '008', '009', '967', '968', '969', '995', '996', '997', '998', '999']);
const AIR_ONLY_ZIP5 = new Set(['90704']);

function isGroundService(code) {
  return GROUND_SERVICE_CODES.has(String(code || '').trim());
}

// True when dry ice to (or from) this address must travel as air.
function dryIceRequiresAir(party = {}) {
  const state = String(party.state || '').trim().toUpperCase();
  if (AIR_ONLY_STATES.has(state)) {
    return true;
  }
  const zip = String(party.zipcode || party.postalCode || '').replace(/\D/g, '');
  return AIR_ONLY_ZIP5.has(zip.slice(0, 5)) || AIR_ONLY_ZIP3.has(zip.slice(0, 3));
}

function shipmentDeclaresDryIce({ dryIceKg, serviceCode, shipFrom, shipTo }) {
  if (!(Number(dryIceKg) > 0)) {
    return false;
  }
  return !isGroundService(serviceCode) || dryIceRequiresAir(shipFrom) || dryIceRequiresAir(shipTo);
}

// Same credentials work on both hosts, so the client refuses a host that does not match the runtime.
// A simulation client always uses CIE: it only quotes and validates, and cannot buy or void a label.
function resolveUpsTarget(env, runtime, options = {}) {
  if (options.simulationOnly) {
    return { envName: 'cie', baseUrl: UPS_BASE_URLS.cie };
  }
  const envName = String(env || 'cie').trim().toLowerCase();
  const runtimeName = String(runtime || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(UPS_BASE_URLS, envName)) {
    throw new Error('UPS env must be cie or production.');
  }
  if (envName === 'production' && runtimeName !== 'production') {
    throw new Error('UPS production requires EDEN_RUNTIME=production.');
  }
  if (runtimeName === 'production' && envName !== 'production') {
    throw new Error('EDEN_RUNTIME=production requires UPS env production.');
  }
  return { envName, baseUrl: UPS_BASE_URLS[envName] };
}

function upstreamDetails(code, response, extra = {}) {
  const upsCode = response.body?.response?.errors?.[0]?.code;
  return {
    code,
    status: response.status,
    ...(upsCode ? { ups_code: String(upsCode) } : {}),
    ...extra
  };
}

function serviceLabel(code) {
  const key = String(code || '').trim();
  return SERVICE_LABELS[key] || `UPS ${key || 'Service'}`;
}

function mapRatedShipments(ratedShipments) {
  return (Array.isArray(ratedShipments) ? ratedShipments : [])
    .map((row) => {
      const code = String(row?.Service?.Code || row?.serviceCode || '').trim();
      const monetary = Number(row?.TotalCharges?.MonetaryValue || row?.NegotiatedRateCharges?.TotalCharge?.MonetaryValue || row?.monetaryValue || NaN);
      const daysRaw = row?.GuaranteedDelivery?.BusinessDaysInTransit
        || row?.TimeInTransit?.ServiceSummary?.EstimatedArrival?.BusinessDaysInTransit
        || row?.deliveryDays;
      const deliveryDays = Number(daysRaw);
      return {
        serviceCode: code,
        monetaryValue: monetary,
        deliveryDays: Number.isFinite(deliveryDays) && deliveryDays > 0 ? deliveryDays : null,
        currency: String(row?.TotalCharges?.CurrencyCode || row?.currency || 'USD').toUpperCase(),
        label: serviceLabel(code),
        raw: row
      };
    })
    .filter((row) => row.serviceCode && Number.isFinite(row.monetaryValue) && row.monetaryValue >= 0);
}

function pickRate(ratedShipments, allowedServiceCodes = ['03']) {
  const allowed = new Set((allowedServiceCodes || []).map((code) => String(code).trim()).filter(Boolean));
  const rows = mapRatedShipments(ratedShipments);

  const eligible = allowed.size > 0
    ? rows.filter((row) => allowed.has(row.serviceCode))
    : rows;

  if (!eligible.length) {
    return null;
  }

  const ground = eligible.find((row) => row.serviceCode === '03');
  if (ground) {
    return ground;
  }

  return eligible.slice().sort((a, b) => a.monetaryValue - b.monetaryValue)[0];
}

function upsDate(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  return date.toISOString().slice(0, 10).replace(/-/g, '');
}

class UpsClient {
  constructor(options = {}) {
    this.clientId = String(options.clientId || '').trim();
    this.clientSecret = String(options.clientSecret || '').trim();
    this.accountNumber = String(options.accountNumber || '').trim();
    const target = resolveUpsTarget(options.env, options.runtime, { simulationOnly: options.simulationOnly });
    Object.defineProperty(this, 'simulationOnly', { value: Boolean(options.simulationOnly), enumerable: true });
    Object.defineProperty(this, 'envName', { value: target.envName, enumerable: true });
    Object.defineProperty(this, 'baseUrl', { value: target.baseUrl, enumerable: true });
    this.timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 5000;
    this.transactionSrc = String(options.transactionSrc || 'eden-bowls').trim() || 'eden-bowls';
    this.fetchImpl = options.fetchImpl;
    this.tokenCache = null;
  }

  isConfigured() {
    return Boolean(this.clientId && this.clientSecret);
  }

  ensureCanShip() {
    if (this.simulationOnly) {
      throw new HttpError(409, 'The UPS simulation client cannot create or void shipments.', { code: 'ups_simulation_only' });
    }
  }

  ensureConfigured() {
    if (!this.isConfigured()) {
      throw new HttpError(503, 'UPS credentials are not configured.', { code: 'ups_not_configured' });
    }
  }

  async request(path, options = {}) {
    this.ensureConfigured();
    const send = async () => {
      const headers = {
        Accept: 'application/json',
        ...(await this.authHeaders()),
        ...(options.headers || {})
      };
      if (options.jsonBody !== undefined) {
        headers['Content-Type'] = 'application/json';
      }
      return fetchJson(`${this.baseUrl}${path}`, {
        method: options.method || 'GET',
        headers,
        body: options.jsonBody !== undefined ? options.jsonBody : options.body,
        timeoutMs: Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : this.timeoutMs,
        fetchImpl: this.fetchImpl
      });
    };

    let response = await send();
    if (response.status === 401) {
      // A rejected token is dropped either way. Shipment creation is not repeated here.
      this.tokenCache = null;
      if (options.retryOnUnauthorized !== false) {
        response = await send();
      }
    }

    if (response.timeout) {
      const error = new HttpError(504, 'UPS request timed out.', { code: 'ups_timeout' });
      error.upsTimeout = true;
      throw error;
    }

    if (response.networkError) {
      const error = new HttpError(503, 'UPS network error.', { code: 'ups_network_error' });
      error.upsNetwork = true;
      throw error;
    }

    if (!response.ok) {
      const message = response.body?.response?.errors?.[0]?.message
        || response.body?.message
        || 'UPS request failed.';
      throw new HttpError(502, message, upstreamDetails('ups_upstream_error', response));
    }

    return response.body;
  }

  async getAccessToken() {
    const now = Date.now();
    if (this.tokenCache && this.tokenCache.baseUrl === this.baseUrl && this.tokenCache.expiresAt > now + 30_000) {
      return this.tokenCache.accessToken;
    }

    const basic = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
    const headers = {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    };
    if (this.accountNumber) {
      headers['x-merchant-id'] = this.accountNumber;
    }

    const response = await fetchJson(`${this.baseUrl}/security/v1/oauth/token`, {
      method: 'POST',
      headers,
      body: 'grant_type=client_credentials',
      timeoutMs: this.timeoutMs,
      fetchImpl: this.fetchImpl
    });

    if (response.timeout) {
      throw new HttpError(504, 'UPS OAuth timed out.', { code: 'ups_timeout', stage: 'oauth' });
    }
    if (!response.ok || !response.body?.access_token) {
      throw new HttpError(502, 'Unable to authenticate with UPS.', upstreamDetails('ups_oauth_failed', response, { stage: 'oauth' }));
    }

    const expiresIn = Number(response.body.expires_in || 14399);
    this.tokenCache = {
      baseUrl: this.baseUrl,
      accessToken: String(response.body.access_token),
      expiresAt: now + Math.max(60, expiresIn) * 1000
    };
    return this.tokenCache.accessToken;
  }

  async authHeaders() {
    const token = await this.getAccessToken();
    return {
      Authorization: `Bearer ${token}`,
      transId: randomUUID().replace(/-/g, ''),
      transactionSrc: this.transactionSrc,
      ...(this.accountNumber ? { 'x-merchant-id': this.accountNumber } : {})
    };
  }

  buildAddress(party = {}) {
    return {
      Name: String(party.name || 'Shipper').slice(0, 35),
      AttentionName: String(party.name || 'Shipper').slice(0, 35),
      Phone: party.phone ? { Number: String(party.phone).replace(/\D/g, '').slice(0, 15) || '0000000000' } : undefined,
      ShipperNumber: party.shipperNumber || undefined,
      Address: {
        AddressLine: [party.street, party.street2].filter(Boolean).map((line) => String(line).slice(0, 35)),
        City: String(party.city || '').slice(0, 30),
        StateProvinceCode: String(party.state || '').slice(0, 5),
        PostalCode: String(party.zipcode || party.postalCode || '').replace(/\D/g, '').slice(0, 9),
        CountryCode: String(party.country || 'US').toUpperCase().slice(0, 2)
      }
    };
  }

  buildPackage(pkg = {}, { declareDryIce = false } = {}) {
    const dryIceKg = Number(pkg.dry_ice_kg);
    const withDryIce = declareDryIce && dryIceKg > 0;
    return {
      PackagingType: { Code: '02', Description: 'Customer Supplied Package' },
      Dimensions: {
        UnitOfMeasurement: { Code: 'IN', Description: 'Inches' },
        Length: String(Number(pkg.length_in || pkg.length || 12)),
        Width: String(Number(pkg.width_in || pkg.width || 12)),
        Height: String(Number(pkg.height_in || pkg.height || 12))
      },
      PackageWeight: {
        UnitOfMeasurement: { Code: 'LBS', Description: 'Pounds' },
        Weight: String(Number(pkg.weight_lb || pkg.weight || 10))
      },
      // Dry ice as a refrigerant (UN1845) under the US DOT rules. Rating needs the unit Description;
      // Shipping accepts it. Not medical, so no MedicalUseIndicator (ups-dry-ice).
      ...(withDryIce ? {
        PackageServiceOptions: {
          DryIce: {
            RegulationSet: 'CFR',
            DryIceWeight: {
              UnitOfMeasurement: { Code: '00', Description: 'Kilograms' },
              Weight: dryIceKg.toFixed(1)
            }
          }
        }
      } : {})
    };
  }

  // UPS Shop rates every service of one package. With dry ice the Ground rows come from a request without the
  // DryIce option and the air rows from one with it, so each service is rated as it would ship.
  async rate({ shipFrom, shipTo, package: pkg, allowedServiceCodes, withTransit = false, pickupDate }) {
    const dryIceKg = Number((pkg || {}).dry_ice_kg);
    const allowed = (allowedServiceCodes || []).map((code) => String(code).trim()).filter(Boolean);
    const wantsGround = allowed.length === 0 || allowed.some(isGroundService);
    const wantsAir = allowed.length === 0 || allowed.some((code) => !isGroundService(code));
    const groundDeclares = shipmentDeclaresDryIce({ dryIceKg, serviceCode: '03', shipFrom, shipTo });
    const airDeclares = Number.isFinite(dryIceKg) && dryIceKg > 0;
    const shop = (declareDryIce) => this.shop({ shipFrom, shipTo, pkg, declareDryIce, withTransit, pickupDate });

    let list;
    if (groundDeclares === airDeclares || !wantsGround || !wantsAir) {
      // One request: either nothing differs between Ground and air, or only one of them is allowed.
      list = await shop(wantsGround ? groundDeclares : airDeclares);
    } else {
      const [groundRows, airRows] = await Promise.all([shop(groundDeclares), shop(airDeclares)]);
      list = [
        ...groundRows.filter((row) => isGroundService(row?.Service?.Code)),
        ...airRows.filter((row) => !isGroundService(row?.Service?.Code))
      ];
    }

    const selected = pickRate(list, allowedServiceCodes);
    if (!selected) {
      throw new HttpError(422, 'No UPS rates available for this destination.', { code: 'ups_no_rates' });
    }

    return {
      ...selected,
      ratedShipments: list
    };
  }

  async shop({ shipFrom, shipTo, pkg, declareDryIce, withTransit, pickupDate }) {
    const shipper = this.buildAddress({ ...shipFrom, shipperNumber: this.accountNumber });
    const shipToAddress = this.buildAddress(shipTo);
    const packageBody = this.buildPackage(pkg, { declareDryIce });

    const body = {
      RateRequest: {
        Request: {
          TransactionReference: { CustomerContext: 'eden-bowls-rate' }
        },
        Shipment: {
          Shipper: shipper,
          ShipTo: shipToAddress,
          ShipFrom: this.buildAddress(shipFrom),
          PaymentDetails: this.accountNumber ? {
            ShipmentCharge: {
              Type: '01',
              BillShipper: { AccountNumber: this.accountNumber }
            }
          } : undefined,
          Package: packageBody,
          ...(withTransit ? {
            ShipmentTotalWeight: packageBody.PackageWeight,
            DeliveryTimeInformation: {
              PackageBillType: '03',
              Pickup: { Date: upsDate(pickupDate) }
            }
          } : {})
        }
      }
    };

    const response = await this.request(`/api/rating/v2403/${withTransit ? 'Shoptimeintransit' : 'Shop'}`, {
      method: 'POST',
      jsonBody: body
    });

    const rated = response?.RateResponse?.RatedShipment
      || response?.RatedShipment
      || [];
    return Array.isArray(rated) ? rated : [rated];
  }

  // UPS Address Validation (XAV). CIE only answers for New York and California addresses.
  async validateAddress(address = {}) {
    const zip = String(address.zipcode || '').replace(/\D/g, '');
    const body = {
      XAVRequest: {
        AddressKeyFormat: {
          AddressLine: [address.street, address.street2].filter(Boolean).map((line) => String(line).slice(0, 35)),
          PoliticalDivision2: String(address.city || '').slice(0, 30),
          PoliticalDivision1: String(address.state || '').toUpperCase().slice(0, 2),
          PostcodePrimaryLow: zip.slice(0, 5),
          ...(zip.length > 5 ? { PostcodeExtendedLow: zip.slice(5, 9) } : {}),
          CountryCode: 'US'
        }
      }
    };

    const response = await this.request('/api/addressvalidation/v2/1', {
      method: 'POST',
      jsonBody: body
    });

    const xav = response?.XAVResponse || {};
    const rawCandidates = xav.Candidate ? (Array.isArray(xav.Candidate) ? xav.Candidate : [xav.Candidate]) : [];
    const candidates = rawCandidates.map((candidate) => {
      const key = candidate?.AddressKeyFormat || {};
      const lines = Array.isArray(key.AddressLine) ? key.AddressLine : [key.AddressLine].filter(Boolean);
      const extended = String(key.PostcodeExtendedLow || '').trim();
      return {
        street: String(lines[0] || '').trim(),
        street2: String(lines[1] || '').trim(),
        city: String(key.PoliticalDivision2 || '').trim(),
        state: String(key.PoliticalDivision1 || '').trim(),
        zipcode: [String(key.PostcodePrimaryLow || '').trim(), extended].filter(Boolean).join('-')
      };
    });
    let status = 'no_candidates';
    if (xav.ValidAddressIndicator !== undefined) {
      status = 'valid';
    } else if (xav.AmbiguousAddressIndicator !== undefined) {
      status = 'ambiguous';
    }
    return { status, candidates };
  }

  // One shipment with one UPS package per box (shipping-boxes); a single `package` is still one package.
  async createShipment({ shipFrom, shipTo, package: pkg, packages, serviceCode }) {
    this.ensureCanShip();
    const code = String(serviceCode || '03').trim() || '03';
    const boxes = Array.isArray(packages) && packages.length > 0 ? packages : [pkg];
    // Rating calls this field PackagingType; Shipping refuses that name and wants Packaging.
    const packageEntries = boxes.map((box) => {
      const declareDryIce = shipmentDeclaresDryIce({ dryIceKg: (box || {}).dry_ice_kg, serviceCode: code, shipFrom, shipTo });
      const { PackagingType: packaging, ...packageBody } = this.buildPackage(box, { declareDryIce });
      return { ...packageBody, Packaging: packaging, Description: 'Eden Bowls' };
    });
    const body = {
      ShipmentRequest: {
        Request: {
          SubVersion: '1801',
          RequestOption: 'nonvalidate',
          TransactionReference: { CustomerContext: 'eden-bowls-ship' }
        },
        Shipment: {
          Description: 'Eden Bowls frozen meals',
          Shipper: this.buildAddress({ ...shipFrom, shipperNumber: this.accountNumber }),
          ShipTo: this.buildAddress(shipTo),
          ShipFrom: this.buildAddress(shipFrom),
          PaymentInformation: {
            ShipmentCharge: {
              Type: '01',
              BillShipper: { AccountNumber: this.accountNumber }
            }
          },
          Service: { Code: code, Description: serviceLabel(code) },
          Package: packageEntries.length === 1 ? packageEntries[0] : packageEntries
        },
        LabelSpecification: {
          LabelImageFormat: { Code: 'GIF', Description: 'GIF' },
          HTTPUserAgent: 'Mozilla/4.5'
        }
      }
    };

    const response = await this.request('/api/shipments/v2409/ship', {
      method: 'POST',
      jsonBody: body,
      retryOnUnauthorized: false
    });

    const results = response?.ShipmentResponse?.ShipmentResults || response?.ShipmentResults || {};
    const packageResults = [].concat(results.PackageResults || []);
    const firstPackage = packageResults[0];
    const trackingNumber = String(
      firstPackage?.TrackingNumber
      || results.ShipmentIdentificationNumber
      || ''
    ).trim();
    const shipmentId = String(results.ShipmentIdentificationNumber || trackingNumber).trim();
    const labelBase64 = String(
      firstPackage?.ShippingLabel?.GraphicImage
      || firstPackage?.ShippingLabel?.HTMLImage
      || ''
    ).trim();
    const monetaryValue = Number(
      results?.ShipmentCharges?.TotalCharges?.MonetaryValue
      || results?.NegotiatedRateCharges?.TotalCharge?.MonetaryValue
      || NaN
    );

    if (!shipmentId || !trackingNumber) {
      throw new HttpError(502, 'UPS shipment response missing tracking number.', {
        code: 'ups_ship_incomplete'
      });
    }

    // UPS answers the packages in the order they were sent.
    const packageLabels = packageResults.map((result) => ({
      trackingNumber: String(result?.TrackingNumber || '').trim(),
      labelBase64: String(result?.ShippingLabel?.GraphicImage || result?.ShippingLabel?.HTMLImage || '').trim()
    }));

    return {
      upsShipmentId: shipmentId,
      trackingNumber,
      serviceCode: code,
      labelFormat: 'GIF',
      labelBase64,
      packages: packageLabels.length > 0 ? packageLabels : [{ trackingNumber, labelBase64 }],
      monetaryValue: Number.isFinite(monetaryValue) ? monetaryValue : null,
      currency: String(results?.ShipmentCharges?.TotalCharges?.CurrencyCode || 'USD'),
      raw: response
    };
  }

  // UPS on-demand pickup (ups-pickup). One call per request: a timeout is never retried here, and the 401 retry is
  // off, as in createShipment, so UPS never gets a second pickup for the same boxes.
  // `totalWeightLb` is the weight of every box together (shipping-boxes); `packageCount` is the number of boxes.
  async createPickup({ pickupDate, readyTime, closeTime, packageCount, shipFrom = {}, serviceCode, totalWeightLb }) {
    this.ensureCanShip();
    const count = Number(packageCount);
    if (!(Number(totalWeightLb) > 0)) {
      throw new HttpError(400, 'Pickup total weight is required.', { code: 'invalid_pickup_weight' });
    }
    const weight = Number(totalWeightLb);
    const code = String(serviceCode || '03').trim() || '03';
    const body = {
      PickupCreationRequest: {
        Request: { TransactionReference: { CustomerContext: 'eden-bowls-pickup' } },
        RatePickupIndicator: 'N',
        Shipper: { Account: { AccountNumber: this.accountNumber, AccountCountryCode: 'US' } },
        PickupDateInfo: {
          PickupDate: String(pickupDate || '').replace(/-/g, ''),
          ReadyTime: String(readyTime || '').replace(':', ''),
          CloseTime: String(closeTime || '').replace(':', '')
        },
        PickupAddress: {
          CompanyName: String(shipFrom.name || 'Eden Bowls').slice(0, 27),
          ContactName: String(shipFrom.name || 'Eden Bowls').slice(0, 22),
          AddressLine: [shipFrom.street, shipFrom.street2].filter(Boolean).map((line) => String(line).slice(0, 73)).join(' ').slice(0, 73),
          City: String(shipFrom.city || '').slice(0, 50),
          StateProvince: String(shipFrom.state || '').slice(0, 5),
          PostalCode: String(shipFrom.zipcode || '').replace(/\D/g, '').slice(0, 9),
          CountryCode: String(shipFrom.country || 'US').toUpperCase().slice(0, 2),
          ResidentialIndicator: 'N',
          Phone: { Number: String(shipFrom.phone || '').replace(/\D/g, '').slice(0, 15) }
        },
        AlternateAddressIndicator: 'N',
        PickupPiece: [{
          ServiceCode: code.padStart(3, '0'),
          Quantity: String(count),
          DestinationCountryCode: 'US',
          ContainerCode: '01'
        }],
        TotalWeight: { Weight: String(Math.round(weight * 10) / 10), UnitOfMeasurement: 'LBS' },
        OverweightIndicator: 'N',
        PaymentMethod: '01'
      }
    };

    const response = await this.request(`/api/pickupcreation/${PICKUP_VERSION}/pickup`, {
      method: 'POST',
      jsonBody: body,
      retryOnUnauthorized: false
    });
    const prn = String(response?.PickupCreationResponse?.PRN || '').trim();
    if (!prn) {
      throw new HttpError(502, 'UPS pickup response missing the confirmation number.', { code: 'ups_pickup_incomplete' });
    }
    return { prn, raw: response };
  }

  async cancelPickup(prn) {
    this.ensureCanShip();
    const number = String(prn || '').trim();
    if (!number) {
      throw new HttpError(400, 'Pickup confirmation number is required.', { code: 'invalid_prn' });
    }
    return this.request(`/api/shipments/${PICKUP_VERSION}/pickup/02`, {
      method: 'DELETE',
      headers: { Prn: number }
    });
  }

  async track(trackingNumber, options = {}) {
    const inquiry = String(trackingNumber || '').trim();
    if (!inquiry) {
      throw new HttpError(400, 'Tracking number is required.', { code: 'invalid_tracking' });
    }
    const response = await this.request(`/api/track/v1/details/${encodeURIComponent(inquiry)}`, {
      method: 'GET',
      timeoutMs: options.timeoutMs
    });
    return response;
  }

  async voidShipment(shipmentIdentificationNumber) {
    this.ensureCanShip();
    const id = String(shipmentIdentificationNumber || '').trim();
    if (!id) {
      throw new HttpError(400, 'Shipment id is required.', { code: 'invalid_shipment_id' });
    }
    const response = await this.request(`/api/shipments/v2409/void/cancel/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    return response;
  }
}

module.exports = {
  UpsClient,
  UPS_BASE_URLS,
  resolveUpsTarget,
  mapRatedShipments,
  pickRate,
  serviceLabel,
  SERVICE_LABELS,
  isGroundService,
  dryIceRequiresAir,
  shipmentDeclaresDryIce
};
