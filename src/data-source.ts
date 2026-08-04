import { DataSource } from 'typeorm';
import { databaseConfig } from './config/base.config';

export const AppDataSource = new DataSource({
  type: 'postgres',
  ...databaseConfig,
  synchronize: false,
  logging: true,
  entities: [__dirname + '/**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
});
