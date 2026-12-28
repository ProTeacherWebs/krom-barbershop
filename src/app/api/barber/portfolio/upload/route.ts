import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext, validatePortfolioUpload } from "@/lib/barber-auth";

export async function POST(req: NextRequest) {
  try {
    const { barberId } = await requireBarberContext();

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Некорректный формат загрузки файла" },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "Файл не найден" }, { status: 400 });
    }

    const check = validatePortfolioUpload({
      type: file.type,
      size: file.size,
      name: file.name,
    });
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const safeBarber = barberId.replace(/[^a-zA-Z0-9_-]/g, "");
    const fileName = `${safeBarber}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${check.ext}`;
    const uploadDir = path.join(process.cwd(), "public", "uploads", "portfolio");
    await mkdir(uploadDir, { recursive: true });
    await writeFile(path.join(uploadDir, fileName), buffer);

    return NextResponse.json(
      { imageUrl: `/uploads/portfolio/${fileName}` },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
