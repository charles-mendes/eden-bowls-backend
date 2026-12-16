const { DataSource } = require('typeorm');
const { buildBreedEntitySchema } = require('./entities/breed.entity');
const { buildPriceZonePolicyEntitySchema } = require('./entities/price-zone-policy.entity');
const { buildWpUserEntitySchema } = require('./entities/wp-user.entity');
const { buildWpUserMetaEntitySchema } = require('./entities/wp-user-meta.entity');
const { buildOnboardingPetEntitySchema } = require('./entities/onboarding-pet.entity');
const { buildOnboardingUserStateEntitySchema } = require('./entities/onboarding-user-state.entity');
const { buildAuthRefreshTokenEntitySchema } = require('./entities/auth-refresh-token.entity');
const { buildOnboardingQuoteEntitySchema } = require('./entities/onboarding-quote.entity');
const {
  buildStripeFirstPurchasePromoEntitySchema,
  buildStripeFirstPurchasePromoMetricEntitySchema
} = require('./entities/stripe-first-purchase-promo.entity');
const { buildStripeSubscriptionEntitySchema } = require('./entities/stripe-subscription.entity');
const { buildStripeWebhookEventEntitySchema } = require('./entities/stripe-webhook-event.entity');
const {
  buildShippingBrSettingsEntitySchema,
  buildShippingUsSettingsEntitySchema
} = require('./entities/shipping-settings.entity');
const { buildFeedbackEntitySchema } = require('./entities/feedback.entity');
const { CreateBreedsTable1700000000000 } = require('./migrations/1700000000000-create-breeds-table');
const { CreatePriceZonePolicyTable1700000000001 } = require('./migrations/1700000000001-create-price-zone-policy-table');
const { CreateProductsCatalogTables1700000000002 } = require('./migrations/1700000000002-create-products-catalog-tables');
const { CreateAuthUserTables1700000000003 } = require('./migrations/1700000000003-create-auth-user-tables');
const { CreateUserOwnedOnboardingTables1700000000004 } = require('./migrations/1700000000004-create-user-owned-onboarding-tables');
const { CreateAuthRefreshTokensTable1700000000005 } = require('./migrations/1700000000005-create-auth-refresh-tokens-table');
const { CreateOnboardingQuotesTable1700000000006 } = require('./migrations/1700000000006-create-onboarding-quotes-table');
const { SeedCurrentAppFlavorsCatalog1700000000007 } = require('./migrations/1700000000007-seed-current-app-flavors-catalog');
const { CreateStripeFirstPurchasePromosTable1700000000008 } = require('./migrations/1700000000008-create-stripe-first-purchase-promos-table');
const { CreateStripeSubscriptionLedgerTables1700000000009 } = require('./migrations/1700000000009-create-stripe-subscription-ledger-tables');
const { CreateShippingSettingsTables1700000000010 } = require('./migrations/1700000000010-create-shipping-settings-tables');
const { CreateFeedbacksTable1700000000011 } = require('./migrations/1700000000011-create-feedbacks-table');
const { AddFeedbackPlaceAndSeed1700000000012 } = require('./migrations/1700000000012-add-feedback-place-and-seed');
const { ExtendUsShippingAndCreateUpsShipments1700000000013 } = require('./migrations/1700000000013-extend-us-shipping-and-create-ups-shipments');
const { SplitStripeAccounts1700000000014 } = require('./migrations/1700000000014-split-stripe-accounts');
const { CreatePrivacyTables1700000000015 } = require('./migrations/1700000000015-create-privacy-tables');
const { CreateAdminAuditEvents1700000000016 } = require('./migrations/1700000000016-create-admin-audit-events');
const { CreateSubscriptionMailClaims1700000000017 } = require('./migrations/1700000000017-create-subscription-mail-claims');
const { CreateSubscriptionProductionCycles1700000000018 } = require('./migrations/1700000000018-create-subscription-production-cycles');
const { AddOnboardingUserStateMarket1700000000019 } = require('./migrations/1700000000019-add-onboarding-user-state-market');
const { AddBackgroundJobSchema1700000000020 } = require('./migrations/1700000000020-add-background-job-schema');
const { CreateDeliveryClosedDays1700000000021 } = require('./migrations/1700000000021-create-delivery-closed-days');
const { AddLedgerChargedDeliveries1700000000022 } = require('./migrations/1700000000022-add-ledger-charged-deliveries');
const { AddLedgerPendingDeliveryChanges1700000000023 } = require('./migrations/1700000000023-add-ledger-pending-delivery-changes');
const { CreateSubscriptionChargedInvoices1700000000024 } = require('./migrations/1700000000024-create-subscription-charged-invoices');
const { AddProductionCyclePayment1700000000025 } = require('./migrations/1700000000025-add-production-cycle-payment');
const { SeedUs2027DeliveryClosedDays1700000000026 } = require('./migrations/1700000000026-seed-us-2027-delivery-closed-days');
const { AddDeliveryClosedDayType1700000000027 } = require('./migrations/1700000000027-add-delivery-closed-day-type');
const { CreateDeliveryCalendarStripeSyncs1700000000028 } = require('./migrations/1700000000028-create-delivery-calendar-stripe-syncs');
const { CreateCustomerInvoices1700000000029 } = require('./migrations/1700000000029-create-customer-invoices');
const { AddUpsShipmentsActiveInvoiceUnique1700000000030 } = require('./migrations/1700000000030-add-ups-shipments-active-invoice-unique');
const { AddShippingHeadquartersAddressFields1700000000031 } = require('./migrations/1700000000031-add-shipping-headquarters-address-fields');
const { CreateCatalogSyncRuns1700000000032 } = require('./migrations/1700000000032-create-catalog-sync-runs');
const { RenameNutritionistRoleToVeterinarian1700000000033 } = require('./migrations/1700000000033-rename-nutritionist-role-to-veterinarian');
const { AddVariationLifeStage1700000000034 } = require('./migrations/1700000000034-add-variation-life-stage');
const { CreateLifeStageLimits1700000000035 } = require('./migrations/1700000000035-create-life-stage-limits');
const { AddPetAgeReference1700000000036 } = require('./migrations/1700000000036-add-pet-age-reference');
const { CreatePetLifeStageTracking1700000000037 } = require('./migrations/1700000000037-create-pet-life-stage-tracking');
const { CreateRecipeContents1700000000038 } = require('./migrations/1700000000038-create-recipe-contents');
const { BackfillVariationRecipeKey1700000000039 } = require('./migrations/1700000000039-backfill-variation-recipe-key');
const { AddRecipeRegistry1700000000040 } = require('./migrations/1700000000040-add-recipe-registry');
const { SeedRecipeLabels1700000000041 } = require('./migrations/1700000000041-seed-recipe-labels');
const { AddRecipeLifeStage1700000000042 } = require('./migrations/1700000000042-add-recipe-life-stage');
const { AddRecipePlanImage1700000000043 } = require('./migrations/1700000000043-add-recipe-plan-image');
const { SeedLifeStageVariations1700000000044 } = require('./migrations/1700000000044-seed-life-stage-variations');
const { AddRecipePresentation1700000000045 } = require('./migrations/1700000000045-add-recipe-presentation');
const { CreateFirstPurchaseTermDiscounts1700000000046 } = require('./migrations/1700000000046-create-first-purchase-term-discounts');
const { AddUsMaxTransitDays1700000000047 } = require('./migrations/1700000000047-add-us-max-transit-days');
const { AddRecipePresentationTag1700000000048 } = require('./migrations/1700000000048-add-recipe-presentation-tag');
const { CreateNutritionParameterSets1700000000049 } = require('./migrations/1700000000049-create-nutrition-parameter-sets');
const { CreateCompanyProfiles1700000000050 } = require('./migrations/1700000000050-create-company-profiles');
const { AddInvoiceIssuerSnapshot1700000000051 } = require('./migrations/1700000000051-add-invoice-issuer-snapshot');
const { CreateLegalDocuments1700000000052 } = require('./migrations/1700000000052-create-legal-documents');
const { CreateAutomatedEmailSettings1700000000053 } = require('./migrations/1700000000053-create-automated-email-settings');
const { CreatePackStock1700000000054 } = require('./migrations/1700000000054-create-pack-stock');
const { AddSubscriptionLifecycleDates1700000000055 } = require('./migrations/1700000000055-add-subscription-lifecycle-dates');
const { BackfillOnboardingUserStateMarket1700000000056 } = require('./migrations/1700000000056-backfill-onboarding-user-state-market');
const { CreateBlingNfe1700000000057 } = require('./migrations/1700000000057-create-bling-nfe');
const { AddBlingNfeEmail1700000000058 } = require('./migrations/1700000000058-add-bling-nfe-email');
const { AddUpsShipmentTracking1700000000059 } = require('./migrations/1700000000059-add-ups-shipment-tracking');
const { AddPlanNoticeSettings1700000000060 } = require('./migrations/1700000000060-add-plan-notice-settings');
const { AddContractStartCharged1700000000061 } = require('./migrations/1700000000061-add-contract-start-charged');
const { AddUpsShipmentStages1700000000062 } = require('./migrations/1700000000062-add-ups-shipment-stages');
const { CreateCourierDeliveries1700000000063 } = require('./migrations/1700000000063-create-courier-deliveries');
const { AddCourierFailureKind1700000000064 } = require('./migrations/1700000000064-add-courier-failure-kind');
const { CreateCustomerContacts1700000000065 } = require('./migrations/1700000000065-create-customer-contacts');
const { CreateDeliveryAddressIssues1700000000066 } = require('./migrations/1700000000066-create-delivery-address-issues');
const { AddNfeMissingFields1700000000067 } = require('./migrations/1700000000067-add-nfe-missing-fields');
const { CreateUpsPickups1700000000068 } = require('./migrations/1700000000068-create-ups-pickups');
const { AddUsDryIceKg1700000000069 } = require('./migrations/1700000000069-add-us-dry-ice-kg');
const { CreateShippingBoxes1700000000070 } = require('./migrations/1700000000070-create-shipping-boxes');
const { AddSubscriptionCheckoutSnapshot1700000000071 } = require('./migrations/1700000000071-add-subscription-checkout-snapshot');
const { CloseAddressIssuesOfEndedSubscriptions1700000000072 } = require('./migrations/1700000000072-close-address-issues-of-ended-subscriptions');
const { CreatePlanSettings1700000000073 } = require('./migrations/1700000000073-create-plan-settings');
const { AddRecipeContentProduct1700000000074 } = require('./migrations/1700000000074-add-recipe-content-product');
const { SplitPlanProducts1700000000075 } = require('./migrations/1700000000075-split-plan-products');
const { SplitFirstPurchaseMisconfigByAccount1700000000076 } = require('./migrations/1700000000076-split-first-purchase-misconfig-by-account');
const { NutritionParametersVetDocument1700000000077 } = require('./migrations/1700000000077-nutrition-parameters-vet-document');
const { NutritionDefaultFoodEnergy1700000000078 } = require('./migrations/1700000000078-nutrition-default-food-energy');
const { NutritionGiantBreeds1700000000079 } = require('./migrations/1700000000079-nutrition-giant-breeds');
const { AddBrDeliveryDays1700000000080 } = require('./migrations/1700000000080-add-br-delivery-days');
const { CreateDeliveryOperatingWeek1700000000081 } = require('./migrations/1700000000081-create-delivery-operating-week');
const { CreateMediaAssets1700000000082 } = require('./migrations/1700000000082-create-media-assets');
const { LinkRecipePlanImageAsset1700000000083 } = require('./migrations/1700000000083-link-recipe-plan-image-asset');
const { LinkRecipeBannerImageAsset1700000000084 } = require('./migrations/1700000000084-link-recipe-banner-image-asset');
const { AddUsShippingCharge1700000000087 } = require('./migrations/1700000000087-add-us-shipping-charge');
const { AddUsSkipDryIceInTest1700000000088 } = require('./migrations/1700000000088-add-us-skip-dry-ice-in-test');
const { AddCatalogSyncRunStripeAccount1700000000089 } = require('./migrations/1700000000089-add-catalog-sync-run-stripe-account');
const { CreateCustomerPurchaseTrail1700000000090 } = require('./migrations/1700000000090-create-customer-purchase-trail');
const { FillMissingRecipeLabels1700000000091 } = require('./migrations/1700000000091-fill-missing-recipe-labels');
const { FillMissingRecipePresentations1700000000092 } = require('./migrations/1700000000092-fill-missing-recipe-presentations');
const { DropUsSkipDryIceInTest1700000000093 } = require('./migrations/1700000000093-drop-us-skip-dry-ice-in-test');
const { buildPackStockItemEntitySchema, buildPackStockMovementEntitySchema } = require('./entities/pack-stock.entity');
const { buildBackgroundJobCursorEntitySchema } = require('./entities/background-job-cursor.entity');
const { buildDeliveryClosedDayEntitySchema } = require('./entities/delivery-closed-day.entity');
const { buildPrivacyConsentEntitySchema } = require('./entities/privacy-consent.entity');
const { buildPrivacyRequestEntitySchema } = require('./entities/privacy-request.entity');
const { buildAdminAuditEventEntitySchema } = require('./entities/admin-audit-event.entity');
const { buildSubscriptionMailClaimEntitySchema } = require('./entities/subscription-mail-claim.entity');
const { buildSubscriptionProductionCycleEntitySchema } = require('./entities/subscription-production-cycle.entity');

function buildDataSourceOptions(env) {
  return {
    type: 'mysql',
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    entities: [
      buildBreedEntitySchema(env.BREEDS_TABLE_NAME),
      buildPriceZonePolicyEntitySchema(env.PRICE_ZONE_POLICY_TABLE_NAME),
      buildWpUserEntitySchema(env.WP_USERS_TABLE_NAME),
      buildWpUserMetaEntitySchema(env.WP_USERMETA_TABLE_NAME),
      buildOnboardingPetEntitySchema(),
      buildOnboardingUserStateEntitySchema(),
      buildAuthRefreshTokenEntitySchema(),
      buildOnboardingQuoteEntitySchema(),
      buildStripeFirstPurchasePromoEntitySchema(),
      buildStripeFirstPurchasePromoMetricEntitySchema(),
      buildStripeSubscriptionEntitySchema(),
      buildStripeWebhookEventEntitySchema(),
      buildShippingBrSettingsEntitySchema(),
      buildShippingUsSettingsEntitySchema(),
      buildFeedbackEntitySchema(),
      buildPrivacyConsentEntitySchema(),
      buildPrivacyRequestEntitySchema(),
      buildAdminAuditEventEntitySchema(),
      buildSubscriptionMailClaimEntitySchema(),
      buildSubscriptionProductionCycleEntitySchema(),
      buildPackStockItemEntitySchema(),
      buildPackStockMovementEntitySchema(),
      buildBackgroundJobCursorEntitySchema(),
      buildDeliveryClosedDayEntitySchema()
    ],
    migrations: [
      CreateBreedsTable1700000000000,
      CreatePriceZonePolicyTable1700000000001,
      CreateProductsCatalogTables1700000000002,
      CreateAuthUserTables1700000000003,
      CreateUserOwnedOnboardingTables1700000000004,
      CreateAuthRefreshTokensTable1700000000005,
      CreateOnboardingQuotesTable1700000000006,
      SeedCurrentAppFlavorsCatalog1700000000007,
      CreateStripeFirstPurchasePromosTable1700000000008,
      CreateStripeSubscriptionLedgerTables1700000000009,
      CreateShippingSettingsTables1700000000010,
      CreateFeedbacksTable1700000000011,
      AddFeedbackPlaceAndSeed1700000000012,
      ExtendUsShippingAndCreateUpsShipments1700000000013,
      SplitStripeAccounts1700000000014,
      CreatePrivacyTables1700000000015,
      CreateAdminAuditEvents1700000000016,
      CreateSubscriptionMailClaims1700000000017,
      CreateSubscriptionProductionCycles1700000000018,
      AddOnboardingUserStateMarket1700000000019,
      AddBackgroundJobSchema1700000000020,
      CreateDeliveryClosedDays1700000000021,
      AddLedgerChargedDeliveries1700000000022,
      AddLedgerPendingDeliveryChanges1700000000023,
      CreateSubscriptionChargedInvoices1700000000024,
      AddProductionCyclePayment1700000000025,
      SeedUs2027DeliveryClosedDays1700000000026,
      AddDeliveryClosedDayType1700000000027,
      CreateDeliveryCalendarStripeSyncs1700000000028,
      CreateCustomerInvoices1700000000029,
      AddUpsShipmentsActiveInvoiceUnique1700000000030,
      AddShippingHeadquartersAddressFields1700000000031,
      CreateCatalogSyncRuns1700000000032,
      RenameNutritionistRoleToVeterinarian1700000000033,
      AddVariationLifeStage1700000000034,
      CreateLifeStageLimits1700000000035,
      AddPetAgeReference1700000000036,
      CreatePetLifeStageTracking1700000000037,
      CreateRecipeContents1700000000038,
      BackfillVariationRecipeKey1700000000039,
      AddRecipeRegistry1700000000040,
      SeedRecipeLabels1700000000041,
      AddRecipeLifeStage1700000000042,
      AddRecipePlanImage1700000000043,
      SeedLifeStageVariations1700000000044,
      AddRecipePresentation1700000000045,
      CreateFirstPurchaseTermDiscounts1700000000046,
      AddUsMaxTransitDays1700000000047,
      AddRecipePresentationTag1700000000048,
      CreateNutritionParameterSets1700000000049,
      CreateCompanyProfiles1700000000050,
      AddInvoiceIssuerSnapshot1700000000051,
      CreateLegalDocuments1700000000052,
      CreateAutomatedEmailSettings1700000000053,
      CreatePackStock1700000000054,
      AddSubscriptionLifecycleDates1700000000055,
      BackfillOnboardingUserStateMarket1700000000056,
      CreateBlingNfe1700000000057,
      AddBlingNfeEmail1700000000058,
      AddUpsShipmentTracking1700000000059,
      AddPlanNoticeSettings1700000000060,
      AddContractStartCharged1700000000061,
      AddUpsShipmentStages1700000000062,
      CreateCourierDeliveries1700000000063,
      AddCourierFailureKind1700000000064,
      CreateCustomerContacts1700000000065,
      CreateDeliveryAddressIssues1700000000066,
      AddNfeMissingFields1700000000067,
      CreateUpsPickups1700000000068,
      AddUsDryIceKg1700000000069,
      CreateShippingBoxes1700000000070,
      AddSubscriptionCheckoutSnapshot1700000000071,
      CloseAddressIssuesOfEndedSubscriptions1700000000072,
      CreatePlanSettings1700000000073,
      AddRecipeContentProduct1700000000074,
      SplitPlanProducts1700000000075,
      SplitFirstPurchaseMisconfigByAccount1700000000076,
      NutritionParametersVetDocument1700000000077,
      NutritionDefaultFoodEnergy1700000000078,
      NutritionGiantBreeds1700000000079,
      AddBrDeliveryDays1700000000080,
      CreateDeliveryOperatingWeek1700000000081,
      CreateMediaAssets1700000000082,
      LinkRecipePlanImageAsset1700000000083,
      LinkRecipeBannerImageAsset1700000000084,
      AddUsShippingCharge1700000000087,
      AddUsSkipDryIceInTest1700000000088,
      AddCatalogSyncRunStripeAccount1700000000089,
      CreateCustomerPurchaseTrail1700000000090,
      FillMissingRecipeLabels1700000000091,
      FillMissingRecipePresentations1700000000092,
      DropUsSkipDryIceInTest1700000000093
    ],
    synchronize: false,
    logging: false,
    charset: 'utf8mb4',
    timezone: 'Z'
  };
}

function createDataSource(env) {
  return new DataSource(buildDataSourceOptions(env));
}

module.exports = {
  buildDataSourceOptions,
  createDataSource
};