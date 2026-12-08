type SearchInput = {
  startsAt: string;
  endsAt: string;
  guestCount: number;
  amenities?: ("wifi" | "whiteboard" | "projector" | "display")[];
};

type RoomCard = {
  id: string;
  name: string;
  capacity: number;
  amenities: string[];
  hourlyRateMinor: number;
  totalAmountMinor: number;
  currency: "SGD";
};

type ToolResult =
  | { status: "ok"; demo: true; notice: string; spaces: RoomCard[] }
  | { status: "invalid_input" | "unavailable" };

type ToolConfig = {
  baseUrl: string | undefined;
  token: string | undefined;
  fetcher?: typeof fetch;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function roomCard(value: unknown): RoomCard | undefined {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !/^[a-z0-9-]{1,80}$/.test(value.id) ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    !isPositiveInteger(value.capacity) ||
    !Array.isArray(value.amenities) ||
    !value.amenities.every((amenity: unknown) => typeof amenity === "string") ||
    !isPositiveInteger(value.hourlyRateMinor) ||
    !isPositiveInteger(value.totalAmountMinor) ||
    value.currency !== "SGD"
  ) {
    return undefined;
  }
  const {
    id,
    name,
    capacity,
    amenities,
    hourlyRateMinor,
    totalAmountMinor,
    currency,
  } = value;
  return {
    id,
    name,
    capacity,
    amenities,
    hourlyRateMinor,
    totalAmountMinor,
    currency,
  };
}

function resultFromBody(body: unknown): ToolResult {
  if (
    !isRecord(body) ||
    body.demo !== true ||
    typeof body.notice !== "string" ||
    !body.notice.trim() ||
    !Array.isArray(body.spaces) ||
    body.spaces.length > 50
  ) {
    return { status: "unavailable" };
  }
  const spaces = body.spaces.map(roomCard);
  if (!spaces.every((space) => space !== undefined)) {
    return { status: "unavailable" };
  }
  return { status: "ok", demo: true, notice: body.notice, spaces };
}

export async function searchHiveLavenderAvailability(
  { startsAt, endsAt, guestCount, amenities }: SearchInput,
  { baseUrl, token, fetcher = fetch }: ToolConfig,
): Promise<ToolResult> {
  if (!baseUrl || !token || !/^[a-f0-9]{64}$/.test(token)) {
    return { status: "unavailable" };
  }

  try {
    const origin = new URL(baseUrl);
    if (
      origin.protocol !== "https:" ||
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash
    ) {
      return { status: "unavailable" };
    }
    const response = await fetcher(new URL("/v1/availability/search", origin), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        locationId: "hive-lavender",
        startsAt,
        endsAt,
        guestCount,
        amenities,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 400) {
      return { status: "invalid_input" };
    }
    if (response.status !== 200) {
      return { status: "unavailable" };
    }
    return resultFromBody(await response.json());
  } catch {
    return { status: "unavailable" };
  }
}
