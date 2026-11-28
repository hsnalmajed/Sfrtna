import { NextRequest, NextResponse } from "next/server";
import { agodaHotelDetails, agodaPhoto, agodaWorldDetails } from "@/lib/providers/agoda";

export const dynamic = "force-dynamic";

/**
 * One Agoda hotel's details (Agoda's Hotel Data File): photos, address,
 * description (Arabic when Agoda has it), check-in/out, rooms.
 *   /api/agoda-hotel?id=462868                    (every Agoda hotel: d/)
 *   /api/agoda-hotel?city=riyadh&shard=0&id=…     (our cities' lists, older data)
 * Prices come from /api/agoda-hotels (live), not from here.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const city = sp.get("city") || "";
  const shard = Number(sp.get("shard"));
  const id = Number(sp.get("id"));
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const headers = { "Cache-Control": "public, max-age=86400" };

  if (/^[a-z0-9-]{2,60}$/.test(city) && Number.isInteger(shard) && shard >= 0) {
    const d = await agodaHotelDetails(city, shard, id);
    if (d) {
      return NextResponse.json(
        {
          result: {
            photos: (d.photos ?? []).map((p) => agodaPhoto(p, "1024x768")),
            address: d.addr ?? "",
            addressAr: d.addrAr ?? "",
            overview: d.ov ?? "",
            overviewAr: d.ovAr ?? "",
            checkIn: d.in ?? "",
            checkOut: d.out ?? "",
            rooms: d.rooms ?? null,
          },
        },
        { headers }
      );
    }
  }
  const w = await agodaWorldDetails(id);
  if (!w) return NextResponse.json({ result: null }, { status: 404 });
  const ar = /[؀-ۿ]/;
  const overviewAr = w.o && ar.test(w.o) ? w.o : "";
  const address = w.a ?? "";
  return NextResponse.json(
    {
      result: {
        photos: (w.p ?? []).map((p) => agodaPhoto(p, "1024x768")),
        address: ar.test(address) ? "" : address,
        addressAr: ar.test(address) ? address : "",
        overview: overviewAr ? (w.oe ?? "") : (w.o ?? ""),
        overviewAr,
        checkIn: w.i ?? "",
        checkOut: w.x ?? "",
        rooms: w.r ?? null,
      },
    },
    { headers }
  );
}
