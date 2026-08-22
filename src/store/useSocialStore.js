import { create } from 'zustand';
import { getJSON, KEYS, setJSON } from '../services/storage';

/* Karisabilecek karakterler (I, O, 0, 1) bilerek disarida. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function genCode() {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

const DEFAULTS = {
  myCode: null,
  displayName: '',
  friends: [],          // ['ABC123', ...]
  blockedCodes: [],
  rooms: [],            // [{ roomCode, name }]
  shareIncludePhotos: false,   // GIZLILIK: varsayilan kapali
  published: false,
};

export const useSocialStore = create((set, get) => ({
  ...DEFAULTS,
  loaded: false,

  init: async () => {
    if (get().loaded) return;
    const saved = await getJSON(KEYS.SOCIAL, {});
    const state = { ...DEFAULTS, ...saved };
    if (!state.myCode) state.myCode = genCode();
    set({ ...state, loaded: true });
    await setJSON(KEYS.SOCIAL, state);
  },

  persist: async () => {
    const s = get();
    await setJSON(KEYS.SOCIAL, {
      myCode: s.myCode,
      displayName: s.displayName,
      friends: s.friends,
      blockedCodes: s.blockedCodes,
      rooms: s.rooms,
      shareIncludePhotos: s.shareIncludePhotos,
      published: s.published,
    });
  },

  setDisplayName: async (name) => {
    set({ displayName: name.slice(0, 24) });
    await get().persist();
  },

  setShareIncludePhotos: async (v) => {
    set({ shareIncludePhotos: !!v });
    await get().persist();
  },

  setPublished: async (v) => {
    set({ published: !!v });
    await get().persist();
  },

  addFriend: async (rawCode) => {
    const code = (rawCode || '').trim().toUpperCase();
    const s = get();
    if (!code || code.length < 4) return { ok: false, msg: 'Geçersiz kod.' };
    if (code === s.myCode) return { ok: false, msg: 'Bu senin kendi kodun.' };
    if (s.blockedCodes.includes(code)) return { ok: false, msg: 'Bu kodu engellemiştin.' };
    if (s.friends.includes(code)) return { ok: false, msg: 'Bu arkadaş zaten listende.' };
    set({ friends: [...s.friends, code] });
    await get().persist();
    return { ok: true };
  },

  removeFriend: async (code) => {
    set({ friends: get().friends.filter((c) => c !== code) });
    await get().persist();
  },

  blockCode: async (code) => {
    const s = get();
    set({
      blockedCodes: s.blockedCodes.includes(code) ? s.blockedCodes : [...s.blockedCodes, code],
      friends: s.friends.filter((c) => c !== code),
    });
    await get().persist();
  },

  addRoom: async (room) => {
    const s = get();
    if (s.rooms.some((r) => r.roomCode === room.roomCode)) return;
    set({ rooms: [...s.rooms, room] });
    await get().persist();
  },

  removeRoom: async (roomCode) => {
    set({ rooms: get().rooms.filter((r) => r.roomCode !== roomCode) });
    await get().persist();
  },
}));