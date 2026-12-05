"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import "./student-entry-intro.css";

const playbackWaitLimit = 1800;
const artwork = ["/images/student/pickup-order-check.webp", "/images/student/pickup-poses.webp"];
const shots = [
  { name: "order", duration: 1000 },
  { name: "ready", duration: 650 },
  { name: "handoff", duration: 850 },
  { name: "wave", duration: 420 },
  { name: "farewell", duration: 830 },
] as const;

// 學生登入成功後播放，播完或跳過即前往 destination（登入前要去的頁面）。
export function StudentEntryIntro({ destination }: { destination: string }) {
  const router = useRouter();
  const leaving = useRef(false);
  const [shot, setShot] = useState<(typeof shots)[number]["name"]>();

  useEffect(() => {
    function openDestination() {
      if (leaving.current) return;
      leaving.current = true;
      router.replace(destination);
    }

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return openDestination();

    const playback = new AbortController();
    const { signal } = playback;
    let timer: number;

    function cleanup() {
      playback.abort();
      window.clearTimeout(timer);
    }

    function finish() {
      if (signal.aborted) return;
      cleanup();
      openDestination();
    }

    function playShot(index: number) {
      if (signal.aborted || leaving.current) return;
      const frame = shots[index];
      if (!frame) return finish();
      setShot(frame.name);
      timer = window.setTimeout(() => playShot(index + 1), frame.duration);
    }

    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") finish();
    }, { signal });
    motion.addEventListener("change", (event) => {
      if (event.matches) finish();
    }, { signal });

    timer = window.setTimeout(finish, playbackWaitLimit);
    void Promise.all(artwork.map((url) => {
      const image = new Image();
      image.src = url;
      return image.decode();
    })).then(() => {
      window.clearTimeout(timer);
      playShot(0);
    }, finish);

    return cleanup;
  }, [router, destination]);

  return (
    <main className="student-entry-intro" aria-label="長庚校園餐車開場">
      <Link href={destination} replace prefetch className="entry-intro-skip" onNavigate={() => { leaving.current = true; }}>
        跳過動畫
      </Link>
      <div className="student-pickup-scene" data-shot={shot} role="img" aria-label="女孩確認手機上的取餐單號，接過店員遞來的餐袋並揮手道別">
        <div className="student-pickup-art" />
      </div>
    </main>
  );
}
