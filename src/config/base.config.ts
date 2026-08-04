import * as dotenv from 'dotenv';

dotenv.config();

export const jwtConfig = {
  secret: process.env.JWT_SECRET || 'defaultSecret',
  expiresIn: process.env.JWT_SECRET_EXPIRE || '1d',
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'defaultRefreshSecret',
  refreshExpiresIn: process.env.JWT_REFRESH_SECRET_EXPIRE || '7d',
};

export const databaseConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'myuser',
  password: process.env.DB_PASSWORD || 'mypassword',
  database: process.env.DB_DATABASE || 'network_social',
};

export const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379', 10),
};

export const rabbitmqConfig = {
  host: process.env.RABBITMQ_HOST || 'localhost',
  port: parseInt(process.env.RABBITMQ_PORT || '5672', 10),
  username: process.env.RABBITMQ_USER || 'user',
  password: process.env.RABBITMQ_PASS || 'password',
  url: process.env.RABBITMQ_URL || 'amqp://user:password@localhost:5672',
};
