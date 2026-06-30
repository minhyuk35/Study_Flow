"use client";

import {
  BookOpen,
  CloudRain,
  Coffee,
  Droplets,
  Flame,
  Flower,
  Flower2,
  Heart,
  Leaf,
  MoonStar,
  Snowflake,
  Sparkles,
  Sun,
  TreePine,
  Waves,
} from "lucide-react";

import { cn } from "@/lib/utils";
import {
  type AmbientSound,
  type AmbientTheme,
  useStudyStore,
} from "@/store/studyStore";

export const AMBIENT_THEME_BACKGROUNDS: Record<AmbientTheme, string> = {
  forest:
    "bg-[radial-gradient(circle_at_top,rgba(120,255,180,0.18),transparent_34%),linear-gradient(135deg,#061b14_0%,#102a20_45%,#0f172a_100%)]",
  rain:
    "bg-[radial-gradient(circle_at_top,rgba(120,180,255,0.18),transparent_28%),linear-gradient(135deg,#0b1120_0%,#0f1f36_45%,#1e293b_100%)]",
  cafe:
    "bg-[radial-gradient(circle_at_top,rgba(255,211,140,0.16),transparent_30%),linear-gradient(135deg,#22140c_0%,#3b2417_45%,#111827_100%)]",
  night:
    "bg-[radial-gradient(circle_at_top,rgba(196,181,253,0.18),transparent_30%),linear-gradient(135deg,#020617_0%,#111827_40%,#1e1b4b_100%)]",
  aurora:
    "bg-[radial-gradient(circle_at_top_left,rgba(125,255,212,0.16),transparent_30%),radial-gradient(circle_at_top_right,rgba(125,211,252,0.16),transparent_28%),linear-gradient(135deg,#031525_0%,#11304a_55%,#051b2d_100%)]",
  sunset:
    "bg-[radial-gradient(circle_at_top,rgba(255,140,60,0.22),transparent_32%),linear-gradient(135deg,#1a0805_0%,#3d1608_40%,#1e0f28_100%)]",
  ocean:
    "bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.16),transparent_30%),linear-gradient(135deg,#010f1a_0%,#012a3a_50%,#041a2e_100%)]",
  library:
    "bg-[radial-gradient(circle_at_top,rgba(210,170,90,0.14),transparent_30%),linear-gradient(135deg,#140e06_0%,#2c1f0a_45%,#1a1208_100%)]",
  snow:
    "bg-[radial-gradient(circle_at_top,rgba(200,225,255,0.18),transparent_28%),linear-gradient(135deg,#080d18_0%,#0f1a2e_45%,#131e35_100%)]",
  ember:
    "bg-[radial-gradient(circle_at_bottom,rgba(255,90,20,0.20),transparent_38%),linear-gradient(135deg,#120300_0%,#2a0800_45%,#0f0906_100%)]",
  space:
    "bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.16),transparent_30%),radial-gradient(circle_at_bottom_left,rgba(59,130,246,0.10),transparent_35%),linear-gradient(135deg,#020208_0%,#08091a_50%,#060412_100%)]",
  blossom:
    "bg-[radial-gradient(circle_at_top,rgba(255,182,193,0.22),transparent_32%),linear-gradient(135deg,#1a0c10_0%,#2e1520_45%,#1a0f1a_100%)]",
  lavender:
    "bg-[radial-gradient(circle_at_top,rgba(200,170,255,0.22),transparent_30%),linear-gradient(135deg,#110d1a_0%,#1e1535_45%,#130f2a_100%)]",
  mint:
    "bg-[radial-gradient(circle_at_top,rgba(170,240,210,0.20),transparent_30%),linear-gradient(135deg,#0a1510_0%,#142518_45%,#0d1a15_100%)]",
  peach:
    "bg-[radial-gradient(circle_at_top,rgba(255,200,160,0.20),transparent_30%),linear-gradient(135deg,#1a1008_0%,#2e1e10_45%,#1a1208_100%)]",
};

export const AMBIENT_THEME_OPTIONS: Array<{
  value: AmbientTheme;
  label: string;
  icon: typeof TreePine;
}> = [
  {
    value: "forest",
    label: "forest",
    icon: TreePine,
  },
  {
    value: "rain",
    label: "rain",
    icon: CloudRain,
  },
  {
    value: "cafe",
    label: "cafe",
    icon: Coffee,
  },
  {
    value: "night",
    label: "night",
    icon: MoonStar,
  },
  {
    value: "aurora",
    label: "aurora",
    icon: Waves,
  },
  {
    value: "sunset",
    label: "sunset",
    icon: Sun,
  },
  {
    value: "ocean",
    label: "ocean",
    icon: Droplets,
  },
  {
    value: "library",
    label: "library",
    icon: BookOpen,
  },
  {
    value: "snow",
    label: "snow",
    icon: Snowflake,
  },
  {
    value: "ember",
    label: "ember",
    icon: Flame,
  },
  {
    value: "space",
    label: "space",
    icon: Sparkles,
  },
  {
    value: "blossom",
    label: "blossom",
    icon: Flower,
  },
  {
    value: "lavender",
    label: "lavender",
    icon: Flower2,
  },
  {
    value: "mint",
    label: "mint",
    icon: Leaf,
  },
  {
    value: "peach",
    label: "peach",
    icon: Heart,
  },
];

export const AMBIENT_SOUND_OPTIONS: Array<{
  value: AmbientSound;
  label: string;
  description: string;
}> = [
  { value: "none", label: "무음", description: "배경음 없이 진행" },
  { value: "rain", label: "Rain", description: "가늘고 일정한 노이즈" },
  { value: "lofi", label: "Lo-fi", description: "약한 리듬의 잔잔한 루프" },
  { value: "waves", label: "Wave", description: "호흡을 길게 만드는 파형" },
  { value: "cafe", label: "Cafe", description: "낮은 생활 소음 중심" },
  { value: "fire", label: "Fire", description: "잔불이 타는 낮은 crackle" },
];

type AmbientPlayerProps = {
  className?: string;
};

export function AmbientPlayer({ className }: AmbientPlayerProps) {
  const ambientTheme = useStudyStore((state) => state.ambientTheme);
  const setAmbientTheme = useStudyStore((state) => state.setAmbientTheme);

  return (
    <section className={cn("editor-section", className)}>
      <div className="max-w-none">
        <div>
          <h2 className="type-narrow-title max-w-[18ch]">
            배경은 조용하게,
            <br />
            흐름은 오래 가게 두세요
          </h2>
          <p className="type-body mt-4">
            <span className="block">
              테마와 사운드는 집중을 과장하기보다 마찰을 줄이는 쪽이 좋습니다.
            </span>
            <span className="mt-1 block">
              오래 버틸 수 있는 조합을 하나 정해 두면 세션마다 다시 고민하지 않아도 됩니다.
            </span>
          </p>

          <div className="thin-scroll mt-8 overflow-x-auto overscroll-x-contain pb-2 touch-pan-x">
            <div className="flex w-max min-w-full gap-3">
              {AMBIENT_THEME_OPTIONS.map((theme) => {
                const Icon = theme.icon;
                const isSelected = ambientTheme === theme.value;

                return (
                  <button
                    key={theme.value}
                    type="button"
                    onClick={() => setAmbientTheme(theme.value)}
                    className={cn(
                      "min-w-[200px] shrink-0 border-b border-white/10 px-0 pb-4 pt-0 text-left transition sm:min-w-[220px]",
                      isSelected ? "text-white" : "text-white/58 hover:text-white"
                    )}
                  >
                    <div
                      className={cn(
                        "h-20 w-full rounded-[1.2rem]",
                        AMBIENT_THEME_BACKGROUNDS[theme.value]
                      )}
                    />
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Icon className="size-4" />
                        <p className="text-base font-semibold">{theme.label}</p>
                      </div>
                      <span className="text-[11px] uppercase tracking-[0.22em] text-white/42">
                        {isSelected ? "현재" : "선택"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
