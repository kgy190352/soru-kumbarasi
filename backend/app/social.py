"""Sosyal ve oyunlastirma API'si.

Tasarim ilkeleri (kullanicilar cogunlukla lise ogrencisi - resit olmayabilir):
  - Paylasim TAMAMEN opsiyonel ve varsayilan olarak KAPALI.
  - Fotograf paylasimi ayrica onay ister, varsayilani KAPALI.
  - Kimlik dogrulama yok; kod bilen gorur. Bu kullaniciya acikca soylenir.
  - Her paylasim istendigi an geri alinabilir (unpublish).
  - Sikayet + cihazda engelleme akisi vardir.
Kisisel veri saklanmaz: sadece takma ad, streak sayilari ve
ders/konu basliklari tutulur.
"""

import json
import random
import string
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .db import execute

router = APIRouter(prefix="/api/v1/social", tags=["social"])

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # karisan harfler yok (I,O,0,1)
MAX_NAME = 24
MAX_FRIENDS = 50


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def clean_name(name: str) -> str:
    return (name or "").strip()[:MAX_NAME]


def gen_room_code() -> str:
    for _ in range(20):
        code = "".join(random.choice(CODE_ALPHABET) for _ in range(6))
        exists = execute("SELECT room_code FROM rooms WHERE room_code=?", (code,), "one")
        if not exists:
            return code
    raise HTTPException(500, "Oda kodu uretilemedi")


# ----------------------------- Modeller -----------------------------

class ProfileIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)
    displayName: str = ""
    streakCurrent: int = 0
    streakLongest: int = 0
    streakLastDate: Optional[str] = None
    totalQuestions: int = 0
    masteredCount: int = 0
    reviewsToday: int = 0


class ShareItem(BaseModel):
    examType: str
    subject: str
    topic: str
    tier: str
    mastered: bool = False
    photo: Optional[str] = None


class PublishIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)
    displayName: str = ""
    includePhotos: bool = False
    items: List[ShareItem] = []


class CodesIn(BaseModel):
    codes: List[str] = []


class ReportIn(BaseModel):
    code: str
    reason: str
    note: Optional[str] = None


class RoomCreateIn(BaseModel):
    name: str
    ownerCode: str
    goal: int = 20


class RoomJoinIn(BaseModel):
    code: str
    displayName: str = ""


# ----------------------------- Profil / Streak -----------------------------

@router.post("/profile")
def upsert_profile(p: ProfileIn):
    """Ogrencinin streak ve ilerleme ozetini kaydeder (leaderboard icin)."""
    execute(
        """INSERT INTO profiles
             (code, display_name, streak_current, streak_longest, streak_last_date,
              total_questions, mastered_count, reviews_today, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?)
           ON CONFLICT(code) DO UPDATE SET
             display_name=excluded.display_name,
             streak_current=excluded.streak_current,
             streak_longest=excluded.streak_longest,
             streak_last_date=excluded.streak_last_date,
             total_questions=excluded.total_questions,
             mastered_count=excluded.mastered_count,
             reviews_today=excluded.reviews_today,
             updated_at=excluded.updated_at""",
        (
            p.code.upper(), clean_name(p.displayName), p.streakCurrent, p.streakLongest,
            p.streakLastDate, p.totalQuestions, p.masteredCount, p.reviewsToday, now_iso(),
        ),
    )
    return {"status": "ok"}


@router.post("/leaderboard")
def leaderboard(payload: CodesIn):
    """Verilen kodlarin streak siralamasi. Sira: gunluk seri > rekor > ogrenilen."""
    codes = [c.strip().upper() for c in payload.codes if c and c.strip()][:MAX_FRIENDS]
    if not codes:
        return {"entries": []}
    marks = ",".join("?" for _ in codes)
    rows = execute(
        f"SELECT * FROM profiles WHERE code IN ({marks})", tuple(codes), "all"
    ) or []
    rows.sort(
        key=lambda r: (r["streak_current"], r["streak_longest"], r["mastered_count"]),
        reverse=True,
    )
    return {
        "entries": [
            {
                "code": r["code"],
                "displayName": r["display_name"] or r["code"],
                "streakCurrent": r["streak_current"],
                "streakLongest": r["streak_longest"],
                "totalQuestions": r["total_questions"],
                "masteredCount": r["mastered_count"],
                "reviewsToday": r["reviews_today"],
                "rank": i + 1,
            }
            for i, r in enumerate(rows)
        ],
        "missing": [c for c in codes if not any(r["code"] == c for r in rows)],
    }


# ----------------------------- Kumbara paylasimi -----------------------------

@router.post("/publish")
def publish(p: PublishIn):
    items = [i.model_dump() for i in p.items]
    if not p.includePhotos:
        for i in items:
            i["photo"] = None  # fotograf onayi yoksa sunucuya hic yazilmaz
    payload = {
        "displayName": clean_name(p.displayName),
        "total": len(items),
        "mastered": sum(1 for i in items if i["mastered"]),
        "items": items,
    }
    execute(
        """INSERT INTO shares (code, include_photos, payload, updated_at)
           VALUES (?,?,?,?)
           ON CONFLICT(code) DO UPDATE SET
             include_photos=excluded.include_photos,
             payload=excluded.payload,
             updated_at=excluded.updated_at""",
        (p.code.upper(), 1 if p.includePhotos else 0, json.dumps(payload, ensure_ascii=False), now_iso()),
    )
    return {"status": "ok", "code": p.code.upper(), "total": len(items)}


@router.get("/kumbara/{code}")
def get_kumbara(code: str):
    row = execute("SELECT * FROM shares WHERE code=?", (code.strip().upper(),), "one")
    if not row:
        raise HTTPException(404, "Bu kodla paylasilan bir kumbara bulunamadi.")
    payload = json.loads(row["payload"])
    payload["code"] = row["code"]
    payload["includesPhotos"] = bool(row["include_photos"])
    payload["updatedAt"] = row["updated_at"]
    return payload


@router.delete("/publish/{code}")
def unpublish(code: str):
    execute("DELETE FROM shares WHERE code=?", (code.strip().upper(),))
    return {"status": "ok"}


@router.post("/report")
def report(r: ReportIn):
    execute(
        "INSERT INTO reports (code, reason, note, created_at) VALUES (?,?,?,?)",
        (r.code.strip().upper(), r.reason, r.note, now_iso()),
    )
    return {"status": "ok"}


@router.delete("/account/{code}")
def delete_account(code: str):
    """KVKK/GDPR 'unutulma hakki': bu koda ait TUM sunucu verisini siler.

    Silinenler: profil (takma ad + streak istatistikleri), paylasilan
    kumbara, tum oda uyelikleri. Cihazdaki veriler zaten sunucuya hic
    gonderilmedigi icin kullanicinin kendi telefonunda kalir.

    Kullanicinin acmis oldugu odalar, icindeki diger uyeler magdur
    olmasin diye silinmez; sadece kullanicinin uyeligi kaldirilir."""
    c = code.strip().upper()
    execute("DELETE FROM profiles WHERE code=?", (c,))
    execute("DELETE FROM shares WHERE code=?", (c,))
    execute("DELETE FROM room_members WHERE code=?", (c,))
    return {"status": "ok", "deleted": c}


# ----------------------------- Calisma odalari -----------------------------

@router.post("/rooms")
def create_room(r: RoomCreateIn):
    room_code = gen_room_code()
    execute(
        "INSERT INTO rooms (room_code, name, owner_code, goal, created_at) VALUES (?,?,?,?,?)",
        (room_code, clean_name(r.name) or "Çalışma Odası", r.ownerCode.upper(), max(1, r.goal), now_iso()),
    )
    execute(
        "INSERT OR IGNORE INTO room_members (room_code, code, joined_at) VALUES (?,?,?)",
        (room_code, r.ownerCode.upper(), now_iso()),
    )
    return {"status": "ok", "roomCode": room_code}


@router.post("/rooms/{room_code}/join")
def join_room(room_code: str, r: RoomJoinIn):
    rc = room_code.strip().upper()
    room = execute("SELECT * FROM rooms WHERE room_code=?", (rc,), "one")
    if not room:
        raise HTTPException(404, "Oda bulunamadi.")
    execute(
        "INSERT OR IGNORE INTO room_members (room_code, code, joined_at) VALUES (?,?,?)",
        (rc, r.code.upper(), now_iso()),
    )
    return {"status": "ok", "roomCode": rc, "name": room["name"]}


@router.post("/rooms/{room_code}/leave")
def leave_room(room_code: str, r: RoomJoinIn):
    execute(
        "DELETE FROM room_members WHERE room_code=? AND code=?",
        (room_code.strip().upper(), r.code.upper()),
    )
    return {"status": "ok"}


@router.get("/rooms/{room_code}")
def get_room(room_code: str):
    rc = room_code.strip().upper()
    room = execute("SELECT * FROM rooms WHERE room_code=?", (rc,), "one")
    if not room:
        raise HTTPException(404, "Oda bulunamadi.")
    members = execute(
        """SELECT p.code, p.display_name, p.streak_current, p.streak_longest,
                  p.reviews_today, p.mastered_count, p.total_questions
           FROM room_members m LEFT JOIN profiles p ON p.code = m.code
           WHERE m.room_code=?""",
        (rc,), "all",
    ) or []
    entries = []
    for m in members:
        if not m.get("code"):
            continue
        entries.append({
            "code": m["code"],
            "displayName": m["display_name"] or m["code"],
            "streakCurrent": m["streak_current"] or 0,
            "streakLongest": m["streak_longest"] or 0,
            "reviewsToday": m["reviews_today"] or 0,
            "masteredCount": m["mastered_count"] or 0,
            "totalQuestions": m["total_questions"] or 0,
        })
    entries.sort(key=lambda e: (e["reviewsToday"], e["streakCurrent"]), reverse=True)
    for i, e in enumerate(entries):
        e["rank"] = i + 1
    today_total = sum(e["reviewsToday"] for e in entries)
    return {
        "roomCode": rc,
        "name": room["name"],
        "goal": room["goal"],
        "ownerCode": room["owner_code"],
        "memberCount": len(entries),
        "todayTotal": today_total,
        "members": entries,
    }