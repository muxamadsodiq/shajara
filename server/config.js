import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'data');
export const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(ROOT_DIR, 'uploads');
export const AVATAR_DIR = path.join(UPLOAD_DIR, 'avatars');
export const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(DATA_DIR, 'shajara.sqlite');
export const PORT = Number(process.env.PORT || 3001);
export const JWT_SECRET =
  process.env.JWT_SECRET || 'shajara-local-development-secret';
export const CLIENT_ORIGIN =
  process.env.CLIENT_ORIGIN || 'http://localhost:5173';
