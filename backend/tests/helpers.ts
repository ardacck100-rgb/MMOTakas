import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();
export const api = () => request(app);

let counter = 0;
export async function registerUser(prefix = 'user') {
  counter++;
  const username = `${prefix}${Date.now().toString(36)}${counter}`.slice(0, 20);
  const res = await api()
    .post('/api/v1/auth/register')
    .send({ username, email: `${username}@test.local`, password: 'Sifre1234', acceptTerms: true });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { ...res.body, username, auth: { Authorization: `Bearer ${res.body.accessToken}` } } as {
    user: { id: string; username: string };
    accessToken: string;
    refreshToken: string;
    username: string;
    auth: { Authorization: string };
  };
}

export async function loginAdmin() {
  const res = await api().post('/api/v1/auth/login').send({ login: 'admin', password: 'Admin12345' });
  return { ...res.body, auth: { Authorization: `Bearer ${res.body.accessToken}` } };
}
