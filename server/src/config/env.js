import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  cors_origin: process.env.CORS_ORIGIN || 'http://localhost:4200',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'rutvik_erp',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'rutvik_infotech_dev_jwt_secret_2026',
    expires_in: process.env.JWT_EXPIRES_IN || '7d',
  },
};
