/**
 * Fact Card system for displaying information at video timestamps
 */

export interface FactCard {
  timestamp: number; // Time in seconds when card should appear
  title: string;
  content: string;
  duration?: number; // How long to show (default: 60 seconds)
  position?: { x: number; y: number; z: number }; // Optional custom position
}

/**
 * Default fact cards - can be replaced with video-specific facts
 * or generated dynamically
 */
export const DEFAULT_FACT_CARDS: FactCard[] = [
  {
    timestamp: 15, // 00:15
    title: 'Fun Fact',
    content: 'This forest scene was rendered using 12M polygons.',
    duration: 60, // Increased from 30 to 60 seconds for better visibility
  },
  {
    timestamp: 68, // 01:08
    title: 'Trivia',
    content: "This character's animation uses blendshape rigging.",
    duration: 60, // Increased from 30 to 60 seconds for better visibility
  },
  {
    timestamp: 100, // 01:40
    title: 'Fun Fact',
    content: 'This forest scene was rendered using 12M polygons.',
    duration: 60, // Increased from 30 to 60 seconds for better visibility
  },
  {
    timestamp: 150, // 02:30
    title: 'Scene Highlight',
    content: 'The lighting shifts to blue, indicating mood change.',
    duration: 60, // Increased from 30 to 60 seconds for better visibility
  },
];

/**
 * Generate fact cards from video metadata or user input
 * This is a placeholder - can be extended with AI/LLM integration
 */
export function generateFactCards(videoUrl: string, videoId?: string): FactCard[] {

  return DEFAULT_FACT_CARDS;
}

/**
 * Get active fact card for current video time
 */
export function getActiveFactCard(
  currentTime: number,
  factCards: FactCard[]
): FactCard | null {
  for (const card of factCards) {
    const startTime = card.timestamp;
    const endTime = startTime + (card.duration || 60);
    
    if (currentTime >= startTime && currentTime < endTime) {
      return card;
    }
  }
  return null;
}

