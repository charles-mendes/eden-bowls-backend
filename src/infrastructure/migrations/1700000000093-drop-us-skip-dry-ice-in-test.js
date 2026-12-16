const TABLE = 'shipping_us_settings';
const COLUMN = 'skip_dry_ice_in_test';

// dry-ice-ground: UPS Ground no longer gets the dry ice declaration on any host (it is not regulated by ground in
// the 48 contiguous states, and UPS does not offer Ground with it), so the CIE switch of migration 088 is gone.
class DropUsSkipDryIceInTest1700000000093 {
  name = 'DropUsSkipDryIceInTest1700000000093';

  async up(queryRunner) {
    if ((await queryRunner.hasTable(TABLE)) && (await queryRunner.hasColumn(TABLE, COLUMN))) {
      await queryRunner.query(`ALTER TABLE \`${TABLE}\` DROP COLUMN \`${COLUMN}\``);
    }
  }

  async down(queryRunner) {
    if ((await queryRunner.hasTable(TABLE)) && !(await queryRunner.hasColumn(TABLE, COLUMN))) {
      await queryRunner.query(`ALTER TABLE \`${TABLE}\` ADD COLUMN \`${COLUMN}\` TINYINT(1) NOT NULL DEFAULT 0`);
    }
  }
}

module.exports = {
  DropUsSkipDryIceInTest1700000000093
};
