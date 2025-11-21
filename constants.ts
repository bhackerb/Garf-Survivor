
export const GAME_WIDTH = 2000;
export const GAME_HEIGHT = 2000;
export const VIEWPORT_WIDTH = window.innerWidth;
export const VIEWPORT_HEIGHT = window.innerHeight;

export const PLAYER_SIZE = 50; // Slightly fatter garfield
export const PLAYER_BASE_SPEED = 4;
export const PLAYER_BASE_HP = 100;
export const PLAYER_BASE_COOLDOWN = 30; // Frames

// Optimization Limits
export const MAX_PARTICLES = 40; // Hard limit to prevent lag
export const MAX_FLOATING_TEXTS = 15; // Hard limit to prevent lag

// Dash Constants
export const DASH_DURATION = 12; // Frames
export const DASH_COOLDOWN = 60; // Frames
export const DASH_SPEED_MULTIPLIER = 3.5;

// Aura Constants
export const AURA_BASE_RADIUS = 120;
export const AURA_BASE_DAMAGE = 0.5; // Damage per frame

// Sauce Constants
export const SAUCE_DROP_RATE = 15; // Frames between drops
export const SAUCE_DURATION = 180; // 3 seconds
export const SAUCE_BASE_DAMAGE = 2; // Damage per frame

// Coffee Constants
export const COFFEE_COOLDOWN = 5; // Very fast
export const COFFEE_LIFE = 20; // Short range
export const COFFEE_SPEED = 12; 

// Snore Constants
export const SNORE_COOLDOWN_BASE = 180; // 3 seconds
export const SNORE_RADIUS_BASE = 150;

// Pickups (Rare extra healing)
export const HEALTH_DROP_RATE = 0.01; 
export const HEALTH_VALUE = 50;
export const PICKUP_LIFETIME = 600; 

export const ENEMY_SPAWN_RATE = 45; // Faster spawn rate as some are good
export const BASE_XP_DROP = 10;

// Boss Constants
export const BOSS_TIME_THRESHOLD = 10800; // 3 minutes at 60fps
export const BOSS_HP_BASE = 5000;
export const BOSS_SIZE = 200;

// Visual Assets (Emojis)
export const SPRITES = {
  PLAYER: '🐱',
  // Good Food (XP/Heal)
  PIZZA: '🍕',
  LASAGNA: '🥘',
  DONUT: '🍩',
  // Bad Food (Enemies)
  BROCCOLI: '🥦',
  KALE: '🥬',
  RAISINS: '🍇', 
  // Boss
  BOSS: '🥗', // The Giant Salad
  // Weapons
  PROJECTILE: '🥘', // Lasagna Pan (Default)
  STEAM: '💨', // Coffee Breath
  ZZZ: '💤', // Snore
  XP: '✨', // Sparkles
  SAUCE: '🧀', // Cheese sauce
  HEALTH: '☕', // Coffee
  // Obstacles
  CHAIR: '🪑',
  PLANT: '🪴',
  TRASH: '🗑️',
  // Orbitals
  ORBITAL: '🍕', // Pizza cutter wheel (visually represented as a pizza slice or wheel)
};

export const COLORS = {
  bg: 'bg-orange-50',
  accent: 'text-orange-600',
};

// Light Kitchen Floor Pattern for high contrast
export const MAP_STYLE = {
    background: `
        repeating-linear-gradient(45deg, #fef3c7 25%, transparent 25%, transparent 75%, #fef3c7 75%, #fef3c7),
        repeating-linear-gradient(45deg, #fef3c7 25%, #fffbeb 25%, #fffbeb 75%, #fef3c7 75%, #fef3c7)
    `,
    backgroundSize: '100px 100px',
    backgroundColor: '#fffbeb' // amber-50 / amber-100
}
