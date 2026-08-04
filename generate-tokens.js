const fs = require('fs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Client } = require('pg');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'adasdasdsadsadsadsa';
const numTokens = 1000;
const tokens = [];

const client = new Client({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  user: process.env.DB_USERNAME || 'myuser',
  password: process.env.DB_PASSWORD || 'mypassword',
  database: process.env.DB_DATABASE || 'network_social',
});

async function main() {
  console.log(`Đang sinh ${numTokens} JWT tokens và insert vào Database...`);
  await client.connect();

  const values = [];
  const placeholders = [];

  for (let i = 1; i <= numTokens; i++) {
    const userId = crypto.randomUUID();
    const payload = {
      sub: userId,
      email: `${userId}@example.com`
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1d' });
    tokens.push(token);

    // Prepare batch insert
    const offset = (i - 1) * 4;
    placeholders.push(`($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4})`);
    values.push(userId, `${userId}`, `${userId}@example.com`, 'hashedpassword');
  }

  // Cấu trúc bảng: id, username, email, password
  const query = `
    INSERT INTO users (id, username, email, password)
    VALUES ${placeholders.join(', ')}
    ON CONFLICT (id) DO NOTHING
  `;

  await client.query(query, values);
  await client.end();

  fs.writeFileSync('tokens.json', JSON.stringify(tokens, null, 2));
  console.log('✅ Đã lưu thành công vào file tokens.json và chèn user vào Database.');
}

main().catch(err => {
  console.error('Lỗi:', err);
  process.exit(1);
});
