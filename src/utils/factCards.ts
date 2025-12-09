export interface FactCard {
  timestamp: number;
  title: string;
  content: string;
  duration?: number;
  position?: { x: number; y: number; z: number };
}

export interface FactCardsResponse {
  video_id: string;
  title: string;
  duration: number;
  fact_cards: FactCard[];
}

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';

export const DEFAULT_FACT_CARDS: FactCard[] = [
  {
    timestamp: 10,
    title: 'Welcome',
    content: 'Enjoy the immersive video experience!',
    duration: 45,
  },
  {
    timestamp: 60,
    title: 'Tip',
    content: 'Use WASD to move and mouse to look around.',
    duration: 45,
  },
  {
    timestamp: 120,
    title: 'Note',
    content: 'Press E to exit the portal view.',
    duration: 45,
  },
];

const factCardsCache: Map<string, FactCard[]> = new Map();

export async function fetchFactCards(videoId: string): Promise<FactCard[]> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/youtube/${videoId}/fact-cards?use_ai=true`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data: FactCardsResponse = await response.json();
    
    const factCards = data.fact_cards.map((card, index) => ({
      ...card,
      duration: card.duration || 45,
      position: getFactCardPosition(index),
    }));

    factCardsCache.set(videoId, factCards);
    
    return factCards;

  } catch (error) {
    return DEFAULT_FACT_CARDS;
  }
}

function getFactCardPosition(index: number): { x: number; y: number; z: number } {
  const positions = [
    { x: 1.8, y: 1.4, z: -1.8 },
    { x: -1.8, y: 1.4, z: -1.8 },
    { x: 1.8, y: 1.8, z: -1.8 },
    { x: -1.8, y: 1.8, z: -1.8 },
    { x: 1.8, y: 1.0, z: -1.8 },
    { x: -1.8, y: 1.0, z: -1.8 },
  ];
  return positions[index % positions.length];
}

export function extractVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      return match[1];
    }
  }
  return null;
}

export async function generateFactCards(videoUrl: string, videoId?: string): Promise<FactCard[]> {
  const extractedId = videoId || extractVideoId(videoUrl);
  
  if (extractedId) {
    return await fetchFactCards(extractedId);
  }
  
  return DEFAULT_FACT_CARDS;
}

export function getActiveFactCard(
  currentTime: number,
  factCards: FactCard[]
): FactCard | null {
  for (const card of factCards) {
    const startTime = card.timestamp;
    const endTime = startTime + (card.duration || 45);
    
    if (currentTime >= startTime && currentTime < endTime) {
      return card;
    }
  }
  return null;
}

export function prefetchFactCards(videoUrl: string, videoId?: string): void {
  const extractedId = videoId || extractVideoId(videoUrl);
  if (extractedId && !factCardsCache.has(extractedId)) {
    fetchFactCards(extractedId).catch(() => {});
  }
}

export function clearFactCardsCache(): void {
  factCardsCache.clear();
}
