import { apiFetch } from './client';

const json = (body) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify(body),
});

/* Streak/ilerleme ozetini sunucuya yazar (leaderboard icin). */
export const syncProfile = (profile) => apiFetch('/api/v1/social/profile', json(profile));

/* Arkadas kodlarinin siralamasi. */
export const fetchLeaderboard = (codes) =>
  apiFetch('/api/v1/social/leaderboard', json({ codes }));

/* Kumbara paylasimi. */
export const publishKumbara = (payload) => apiFetch('/api/v1/social/publish', json(payload));
export const fetchKumbara = (code) =>
  apiFetch(`/api/v1/social/kumbara/${encodeURIComponent(code)}`);
export const unpublishKumbara = (code) =>
  apiFetch(`/api/v1/social/publish/${encodeURIComponent(code)}`, { method: 'DELETE' });
export const reportKumbara = (code, reason, note) =>
  apiFetch('/api/v1/social/report', json({ code, reason, note }));

/* KVKK: bu koda ait tum sunucu verisini siler. */
export const deleteAccount = (code) =>
  apiFetch(`/api/v1/social/account/${encodeURIComponent(code)}`, { method: 'DELETE' });

/* Calisma odalari. */
export const createRoom = (name, ownerCode, goal) =>
  apiFetch('/api/v1/social/rooms', json({ name, ownerCode, goal }));
export const joinRoom = (roomCode, code, displayName) =>
  apiFetch(`/api/v1/social/rooms/${encodeURIComponent(roomCode)}/join`, json({ code, displayName }));
export const leaveRoom = (roomCode, code) =>
  apiFetch(`/api/v1/social/rooms/${encodeURIComponent(roomCode)}/leave`, json({ code }));
export const fetchRoom = (roomCode) =>
  apiFetch(`/api/v1/social/rooms/${encodeURIComponent(roomCode)}`);