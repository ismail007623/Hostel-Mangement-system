import {
  BedDouble,
  CalendarDays,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type HeroMetricFooter =
  | { type: "progress"; percent: number; caption: string }
  | { type: "status"; caption: string; tone?: "default" | "warning" }
  | { type: "chart"; caption: string };

export type HeroMetricId = "rooms" | "rent" | "residents" | "payments";

export type HeroMetric = {
  id: HeroMetricId;
  icon: LucideIcon;
  label: string;
  value: string;
  valueAccent?: boolean;
  placement: "top-left" | "bottom-left" | "top-right" | "bottom-right";
  footer: HeroMetricFooter;
};

export const HERO_METRICS: readonly HeroMetric[] = [
  {
    id: "rooms",
    icon: BedDouble,
    label: "Rooms",
    value: "114 / 120",
    footer: { type: "progress", percent: 95, caption: "6 available" },
    placement: "top-left",
  },
  {
    id: "rent",
    icon: CalendarDays,
    label: "Rent",
    value: "Rs 48,000",
    valueAccent: true,
    footer: { type: "status", caption: "6 payments pending", tone: "warning" },
    placement: "bottom-left",
  },
  {
    id: "residents",
    icon: Users,
    label: "Residents",
    value: "114 active",
    footer: { type: "status", caption: "New resident assigned" },
    placement: "top-right",
  },
  {
    id: "payments",
    icon: Wallet,
    label: "Payments",
    value: "Rs 9,12,000",
    valueAccent: true,
    footer: { type: "chart", caption: "Collected this month" },
    placement: "bottom-right",
  },
];

/**
 * Shared scene units (SVG viewBox + CSS %).
 * Building PNG 819×630; opaque mass ends ~y=579 (not the image box).
 * Plinth PNG 1024×341; glass disk y=124–267.
 */
export const HERO_SCENE = {
  w: 1000,
  h: 620,
  cluster: { x: 268, y: 72, w: 464 },
  building: {
    leftPct: 0.04,
    widthPct: 0.92,
    natural: { w: 819, h: 630 },
    contentTop: 50 / 630,
    contentBottom: 579 / 630,
  },
  plinth: {
    leftPct: -0.06,
    widthPct: 1.12,
    natural: { w: 1024, h: 341 },
    contentTop: 124 / 341,
    contentBottom: 267 / 341,
    restInDisk: 0.22,
  },
  card: { w: 228, h: 150 },
  /** Structure corners as fractions of the building PNG box (not foliage). */
  anchors: {
    rooms: { x: 155 / 819, y: 78 / 630 },
    residents: { x: 680 / 819, y: 90 / 630 },
    rent: { x: 89 / 819, y: 555 / 630 },
    payments: { x: 736 / 819, y: 555 / 630 },
  } satisfies Record<HeroMetricId, { x: number; y: number }>,
  /** Equal offset from each corner to the card inner-edge midpoint. */
  wireOffset: { x: 82, y: 16 },
  bulge: 0.1,
} as const;

const { w: SW, h: SH, cluster, building, plinth, card, wireOffset } = HERO_SCENE;

export const BUILDING_BOX = {
  x: cluster.x + cluster.w * building.leftPct,
  y: cluster.y,
  w: cluster.w * building.widthPct,
  h: (cluster.w * building.widthPct * building.natural.h) / building.natural.w,
};

const plinthW = cluster.w * plinth.widthPct;
const plinthH = (plinthW * plinth.natural.h) / plinth.natural.w;
const restFromPlinthTop =
  plinth.contentTop + (plinth.contentBottom - plinth.contentTop) * plinth.restInDisk;

const buildingVisualBottom =
  BUILDING_BOX.y + BUILDING_BOX.h * building.contentBottom;

export const PLINTH_BOX = {
  x: cluster.x + cluster.w * plinth.leftPct,
  y: buildingVisualBottom - plinthH * restFromPlinthTop,
  w: plinthW,
  h: plinthH,
};

export const CLUSTER_HEIGHT = Math.max(
  BUILDING_BOX.y + BUILDING_BOX.h,
  PLINTH_BOX.y + PLINTH_BOX.h,
) - cluster.y;

export function pct(n: number, total: number) {
  return `${(n / total) * 100}%`;
}

function buildingAnchor(id: HeroMetricId) {
  const a = HERO_SCENE.anchors[id];
  return {
    x: BUILDING_BOX.x + BUILDING_BOX.w * a.x,
    y: BUILDING_BOX.y + BUILDING_BOX.h * a.y,
  };
}

export function cardBox(placement: HeroMetric["placement"]) {
  const id = (
    {
      "top-left": "rooms",
      "top-right": "residents",
      "bottom-left": "rent",
      "bottom-right": "payments",
    } as const
  )[placement];
  const corner = buildingAnchor(id);
  const left = placement.endsWith("left");
  const top = placement.startsWith("top");
  const edgeX = left ? corner.x - wireOffset.x : corner.x + wireOffset.x;
  const edgeY = top ? corner.y - wireOffset.y : corner.y + wireOffset.y;
  return {
    x: left ? edgeX - card.w : edgeX,
    y: edgeY - card.h / 2,
    w: card.w,
    h: card.h,
    edgeX,
    edgeY,
  };
}

export function cardLayout(placement: HeroMetric["placement"]) {
  const box = cardBox(placement);
  return {
    left: pct(box.x, SW),
    top: pct(box.y, SH),
    width: pct(box.w, SW),
  };
}

function shallowCurve(ax: number, ay: number, bx: number, by: number, sign: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const off = len * HERO_SCENE.bulge * sign;
  const c1x = ax + dx * 0.4 + nx * off;
  const c1y = ay + dy * 0.4 + ny * off;
  const c2x = ax + dx * 0.6 + nx * off;
  const c2y = ay + dy * 0.6 + ny * off;
  const f = (n: number) => n.toFixed(2);
  return `M ${f(ax)} ${f(ay)} C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(bx)} ${f(by)}`;
}

const WIRE_SIGN: Record<HeroMetricId, number> = {
  rooms: 1,
  residents: -1,
  rent: -1,
  payments: 1,
};

export type HeroWire = {
  id: HeroMetricId;
  d: string;
  buildX: number;
  buildY: number;
  cardX: number;
  cardY: number;
};

export const HERO_WIRES: readonly HeroWire[] = HERO_METRICS.map((metric) => {
  const build = buildingAnchor(metric.id);
  const box = cardBox(metric.placement);
  return {
    id: metric.id,
    d: shallowCurve(build.x, build.y, box.edgeX, box.edgeY, WIRE_SIGN[metric.id]),
    buildX: build.x,
    buildY: build.y,
    cardX: box.edgeX,
    cardY: box.edgeY,
  };
});
