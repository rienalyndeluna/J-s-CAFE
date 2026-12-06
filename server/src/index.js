import './env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import apiRouter from './routes.js';

const app = express();
const port = Number(process.env.PORT) || 5000;

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is required. Copy .env.example to .env and set a secure secret.');
  process.exit(1);
}

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', apiRouter);
app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  if (error?.code === '23505') return response.status(409).json({ message: 'A record with that email or name already exists.' });
  if (['23514', '23503', '22P02'].includes(error?.code)) {
    return response.status(400).json({ message: error.message });
  }
  console.error(error);
  return response.status(500).json({ message: 'An unexpected server error occurred.' });
});

app.listen(port, () => console.log(`J's Cafe API listening on http://localhost:${port}`));
