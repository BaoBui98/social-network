import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFieldUser1785826009467 implements MigrationInterface {
    name = 'AddFieldUser1785826009467'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "followers_count" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "users" ADD "following_count" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "following_count"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "followers_count"`);
    }

}
