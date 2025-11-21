
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GameState, Player, Enemy, Projectile, FloatingText, Upgrade, Particle, SaucePuddle, Pickup, Obstacle } from './types';
import { 
  GAME_WIDTH, GAME_HEIGHT, PLAYER_SIZE, PLAYER_BASE_SPEED, 
  PLAYER_BASE_HP, ENEMY_SPAWN_RATE, SPRITES,
  DASH_DURATION, DASH_COOLDOWN, DASH_SPEED_MULTIPLIER,
  AURA_BASE_RADIUS, AURA_BASE_DAMAGE,
  SAUCE_DROP_RATE, SAUCE_DURATION, SAUCE_BASE_DAMAGE,
  BOSS_TIME_THRESHOLD, BOSS_HP_BASE, BOSS_SIZE,
  HEALTH_DROP_RATE, HEALTH_VALUE, PICKUP_LIFETIME,
  MAX_PARTICLES, MAX_FLOATING_TEXTS, MAP_STYLE,
  COFFEE_COOLDOWN, COFFEE_LIFE, COFFEE_SPEED,
  SNORE_COOLDOWN_BASE, SNORE_RADIUS_BASE
} from './constants';
import EntityRenderer from './components/EntityRenderer';
import { getOpeningCrawl, getGarfTaunt, getUpgradeFlavor, getGameOverMessage, getLocalTaunt } from './services/geminiService';
import { 
  initAudio, playShootSound, playEnemyHitSound, 
  playEnemyDeathSound, playPlayerDamageSound, 
  playLevelUpSound, playXpSound, playGameOverSound,
  playDashSound, startMusic, stopMusic, setSfxEnabled, setMusicEnabled, playHealSound, playEatSound
} from './services/audioService';

// Define upgrades
const UPGRADE_POOL: Omit<Upgrade, 'description' | 'apply'>[] = [
  { id: 'SPEED', name: 'Sugar Rush', stat: 'Movement Speed', rarity: 'COMMON' },
  { id: 'RATE', name: 'Hangry', stat: 'Attack Speed', rarity: 'COMMON' },
  { id: 'DAMAGE', name: 'Fork Throwing', stat: 'Damage', rarity: 'RARE' },
  { id: 'HEALTH', name: 'Thick Fur', stat: 'Max Health', rarity: 'RARE' },
  { id: 'PROJECTILE_SPEED', name: 'Yeet', stat: 'Projectile Speed', rarity: 'COMMON' },
  { id: 'DASH_CD', name: 'Power Nap', stat: 'Dash Cooldown', rarity: 'RARE' },
  { id: 'AURA', name: 'Stink Lines', stat: 'Area Damage', rarity: 'LEGENDARY' },
  { id: 'MULTISHOT', name: 'Double Fisted', stat: 'Projectile Count', rarity: 'LEGENDARY' },
  { id: 'PIERCING', name: 'Sharpened Fork', stat: 'Pierce Count', rarity: 'RARE' },
  { id: 'SAUCE', name: 'Cheese Spill', stat: 'Sauce Trail', rarity: 'LEGENDARY' },
  { id: 'MAGNET', name: 'Aroma', stat: 'Pickup Radius', rarity: 'COMMON' },
  { id: 'ORBITAL', name: 'Pizza Cutter', stat: 'Orbitals', rarity: 'RARE' },
  { id: 'COFFEE', name: 'Morning Brew', stat: 'Coffee Breath', rarity: 'RARE' },
  { id: 'SNORE', name: 'Heavy Sleeper', stat: 'Snore Blast', rarity: 'LEGENDARY' },
];

// Upgrade Implementation Logic
const applyUpgrade = (baseId: string, p: Player): Player => {
    const newP = { ...p };
    if (baseId === 'SPEED') newP.speed *= 1.1;
    if (baseId === 'RATE') newP.maxCooldown = Math.max(5, newP.maxCooldown * 0.9);
    if (baseId === 'DAMAGE') newP.damage += 5;
    if (baseId === 'HEALTH') { newP.maxHp += 20; newP.hp += 20; }
    if (baseId === 'PROJECTILE_SPEED') newP.projectileSpeed *= 1.2;
    if (baseId === 'DASH_CD') newP.dashMaxCooldown = Math.max(20, newP.dashMaxCooldown * 0.8);
    if (baseId === 'AURA') {
        if (newP.auraLevel === 0) {
             newP.auraLevel = 1;
             newP.auraRadius = AURA_BASE_RADIUS;
             newP.auraDamage = AURA_BASE_DAMAGE;
        } else {
             newP.auraLevel++;
             newP.auraRadius *= 1.2;
             newP.auraDamage *= 1.5;
        }
    }
    if (baseId === 'MULTISHOT') newP.projectileCount++;
    if (baseId === 'PIERCING') newP.piercing++;
    if (baseId === 'SAUCE') newP.sauceLevel++;
    if (baseId === 'MAGNET') newP.magnetRadius += 50;
    if (baseId === 'ORBITAL') newP.orbitalCount++;
    if (baseId === 'COFFEE') newP.coffeeLevel++;
    if (baseId === 'SNORE') {
        if (newP.snoreLevel === 0) {
            newP.snoreLevel = 1;
            newP.snoreTimer = SNORE_COOLDOWN_BASE;
            newP.snoreRadius = SNORE_RADIUS_BASE;
            newP.snoreDamage = 30;
        } else {
            newP.snoreLevel++;
            newP.snoreRadius += 30;
            newP.snoreDamage += 20;
        }
    }

    return newP;
};

// Helper for collision
const checkCollision = (rect1: {x: number, y: number, width: number, height: number}, rect2: {x: number, y: number, width: number, height: number}) => {
  return (
    rect1.x < rect2.x + rect2.width &&
    rect1.x + rect1.width > rect2.x &&
    rect1.y < rect2.y + rect2.height &&
    rect1.y + rect1.height > rect2.y
  );
};

// Spatial Hash Class for optimization
class SpatialHash {
  private cellSize: number;
  private grid: Map<string, Enemy[]>;

  constructor(cellSize: number) {
    this.cellSize = cellSize;
    this.grid = new Map();
  }

  clear() {
    this.grid.clear();
  }

  add(enemy: Enemy) {
    const cellKey = this.getKey(enemy.x, enemy.y);
    if (!this.grid.has(cellKey)) {
      this.grid.set(cellKey, []);
    }
    this.grid.get(cellKey)!.push(enemy);
  }

  getPotentialColliders(entity: {x: number, y: number, width: number, height: number}): Enemy[] {
    // Check entity's cell and neighbors
    const keys = new Set<string>();
    const x1 = Math.floor(entity.x / this.cellSize);
    const y1 = Math.floor(entity.y / this.cellSize);
    const x2 = Math.floor((entity.x + entity.width) / this.cellSize);
    const y2 = Math.floor((entity.y + entity.height) / this.cellSize);

    for (let x = x1; x <= x2; x++) {
      for (let y = y1; y <= y2; y++) {
        keys.add(`${x},${y}`);
      }
    }

    let results: Enemy[] = [];
    keys.forEach(k => {
      const cell = this.grid.get(k);
      if (cell) results = results.concat(cell);
    });
    return results;
  }

  private getKey(x: number, y: number) {
    return `${Math.floor(x / this.cellSize)},${Math.floor(y / this.cellSize)}`;
  }
}

const spatialHash = new SpatialHash(200); // 200px cells

export default function App() {
  // --- State ---
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [openingText, setOpeningText] = useState<string>("Loading lore...");
  const [gameOverText, setGameOverText] = useState<string>("");
  const [currentUpgrades, setCurrentUpgrades] = useState<Upgrade[]>([]);
  const [flavorTexts, setFlavorTexts] = useState<{[key: string]: string}>({});
  const [stage, setStage] = useState(1);
  const [bossActive, setBossActive] = useState(false);
  
  // Audio Settings
  const [isMusicOn, setIsMusicOn] = useState(true);
  const [isSfxOn, setIsSfxOn] = useState(true);

  // We use a ref for game state to avoid re-render loops and closure staleness in the loop
  const gameRef = useRef({
    player: {
      id: 'player',
      x: GAME_WIDTH / 2,
      y: GAME_HEIGHT / 2,
      width: PLAYER_SIZE,
      height: PLAYER_SIZE,
      hp: PLAYER_BASE_HP,
      maxHp: PLAYER_BASE_HP,
      speed: PLAYER_BASE_SPEED,
      xp: 0,
      level: 1,
      nextLevelXp: 100,
      attackCooldown: 0,
      maxCooldown: 30,
      damage: 10,
      projectileSpeed: 8,
      pickupRange: 100,
      dx: 0,
      dy: 0,
      dashCooldownTimer: 0,
      dashMaxCooldown: DASH_COOLDOWN,
      isDashing: false,
      dashDurationTimer: 0,
      projectileCount: 1,
      piercing: 0,
      auraLevel: 0,
      auraRadius: 0,
      auraDamage: 0,
      sauceLevel: 0,
      sauceTimer: 0,
      magnetRadius: 150,
      orbitalCount: 0,
      coffeeLevel: 0,
      coffeeTimer: 0,
      snoreLevel: 0,
      snoreTimer: 0,
      snoreRadius: 0,
      snoreDamage: 0,
    } as Player,
    enemies: [] as Enemy[],
    projectiles: [] as Projectile[],
    floatingTexts: [] as FloatingText[],
    particles: [] as Particle[], 
    saucePuddles: [] as SaucePuddle[],
    pickups: [] as Pickup[],
    obstacles: [] as Obstacle[],
    keys: {} as { [key: string]: boolean },
    frameCount: 0,
    score: 0,
    viewport: { x: 0, y: 0 },
    gameTime: 0,
    stageTime: 0, // Tracks time in current stage
  });

  const [renderTrigger, setRenderTrigger] = useState(0); // To force react render
  const requestRef = useRef<number>(0);
  const lastGarfTime = useRef<number>(0); // Timestamp for last automatic taunt

  // --- Initialization ---
  useEffect(() => {
    const init = async () => {
      const crawl = await getOpeningCrawl();
      setOpeningText(crawl);
    };
    init();

    const handleKeyDown = (e: KeyboardEvent) => { 
        const key = e.key.toLowerCase();
        gameRef.current.keys[key] = true; 
        
        if (key === 'p' || key === 'escape') {
             togglePause();
        }
    };
    const handleKeyUp = (e: KeyboardEvent) => { gameRef.current.keys[e.key.toLowerCase()] = false; };
    
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Generate Obstacles
    const obs: Obstacle[] = [];
    for(let i=0; i<40; i++) {
        const x = Math.random() * (GAME_WIDTH - 100) + 50;
        const y = Math.random() * (GAME_HEIGHT - 100) + 50;
        // Dont spawn in center
        if (Math.abs(x - GAME_WIDTH/2) < 200 && Math.abs(y - GAME_HEIGHT/2) < 200) continue;
        
        const typeRand = Math.random();
        let t: Obstacle['type'] = 'CHAIR';
        if (typeRand > 0.33) t = 'PLANT';
        if (typeRand > 0.66) t = 'TRASH';

        obs.push({
            id: `obs-${i}`,
            x,
            y,
            width: 60,
            height: 60,
            type: t
        });
    }
    gameRef.current.obstacles = obs;

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      stopMusic();
    };
  }, []); 

  // --- Audio Toggles ---
  const toggleMusic = () => {
    const newState = !isMusicOn;
    setIsMusicOn(newState);
    setMusicEnabled(newState);
  };

  const toggleSfx = () => {
    const newState = !isSfxOn;
    setIsSfxOn(newState);
    setSfxEnabled(newState);
  }

  const togglePause = () => {
      setGameState(prev => {
          if (prev === GameState.PLAYING) return GameState.PAUSED;
          if (prev === GameState.PAUSED) return GameState.PLAYING;
          return prev;
      });
  }

  // --- Game Loop ---
  const update = useCallback(() => {
    if (gameState !== GameState.PLAYING) return;

    const state = gameRef.current;
    state.frameCount++;
    state.gameTime++;
    state.stageTime++;

    // --- Spatial Hash Update ---
    spatialHash.clear();
    for (const e of state.enemies) {
      spatialHash.add(e);
    }

    // 1. Dash Input Logic
    if ((state.keys[' '] || state.keys['shift']) && state.player.dashCooldownTimer <= 0 && !state.player.isDashing) {
        state.player.isDashing = true;
        state.player.dashDurationTimer = DASH_DURATION;
        state.player.dashCooldownTimer = state.player.dashMaxCooldown;
        playDashSound();
        
        // Burst effect for dash
        for(let i=0; i<5; i++) {
            if (state.particles.length < MAX_PARTICLES) {
                 state.particles.push({
                     id: Math.random().toString(),
                     x: state.player.x,
                     y: state.player.y,
                     width: 10,
                     height: 10,
                     dx: (Math.random() - 0.5) * 5,
                     dy: (Math.random() - 0.5) * 5,
                     life: 20,
                     color: 'white'
                 });
            }
        }
    }

    // Manage Dash State
    let moveSpeed = state.player.speed;
    if (state.player.isDashing) {
        moveSpeed *= DASH_SPEED_MULTIPLIER;
        state.player.dashDurationTimer--;
        if (state.player.dashDurationTimer <= 0) {
            state.player.isDashing = false;
        }
    }
    
    if (state.player.dashCooldownTimer > 0) {
        state.player.dashCooldownTimer--;
    }


    // 2. Player Movement
    let dx = 0;
    let dy = 0;
    if (state.keys['w'] || state.keys['arrowup']) dy = -1;
    if (state.keys['s'] || state.keys['arrowdown']) dy = 1;
    if (state.keys['a'] || state.keys['arrowleft']) dx = -1;
    if (state.keys['d'] || state.keys['arrowright']) dx = 1;

    // Normalize vector
    if (dx !== 0 || dy !== 0) {
      const length = Math.sqrt(dx * dx + dy * dy);
      dx /= length;
      dy /= length;
      
      const nextX = state.player.x + dx * moveSpeed;
      const nextY = state.player.y + dy * moveSpeed;

      // Obstacle Collision
      let collidesX = false;
      let collidesY = false;
      
      // Check X move
      for (const obs of state.obstacles) {
          if (checkCollision({...state.player, x: nextX}, obs)) {
              collidesX = true;
              break;
          }
      }
      if (!collidesX) state.player.x = nextX;

      // Check Y move
      for (const obs of state.obstacles) {
          if (checkCollision({...state.player, y: nextY}, obs)) {
              collidesY = true;
              break;
          }
      }
      if (!collidesY) state.player.y = nextY;


      // Update player direction
      state.player.dx = dx;
      state.player.dy = dy;

      // Bounds
      state.player.x = Math.max(0, Math.min(state.player.x, GAME_WIDTH - state.player.width));
      state.player.y = Math.max(0, Math.min(state.player.y, GAME_HEIGHT - state.player.height));
    }

    // 3. Camera Follow
    state.viewport.x = state.player.x - window.innerWidth / 2 + state.player.width / 2;
    state.viewport.y = state.player.y - window.innerHeight / 2 + state.player.height / 2;

    // Find nearby enemies
    let enemiesInRange: Enemy[] = [];
    let closestEnemy: Enemy | null = null;
    let minDist = Infinity;

    // Simple optimization loop for auto aim
    state.enemies.forEach(e => {
        // Only target bad food!
        if (e.alignment === 'BAD') {
            const dist = Math.sqrt(Math.pow(e.x - state.player.x, 2) + Math.pow(e.y - state.player.y, 2));
            if (dist < 600) enemiesInRange.push(e);
            if (dist < minDist && dist < 600) { // Range check
                minDist = dist;
                closestEnemy = e;
            }
        }
    });


    // 4. Auto Attack (Standard Fork)
    if (state.player.attackCooldown > 0) {
      state.player.attackCooldown--;
    } else {
      if (closestEnemy) {
        const target = closestEnemy as Enemy;
        const baseAngle = Math.atan2(target.y - state.player.y, target.x - state.player.x);
        
        // Multishot Logic
        const count = state.player.projectileCount;
        const angleSpread = 0.2; 
        const startAngle = baseAngle - ((count - 1) * angleSpread) / 2;

        for(let i=0; i<count; i++) {
            const angle = startAngle + i * angleSpread;
            state.projectiles.push({
                id: Math.random().toString(),
                x: state.player.x,
                y: state.player.y,
                width: 25,
                height: 25,
                dx: Math.cos(angle) * state.player.projectileSpeed,
                dy: Math.sin(angle) * state.player.projectileSpeed,
                damage: state.player.damage,
                life: 100,
                pierce: state.player.piercing,
                hitIds: [],
                variant: 'FORK'
            });
        }
        state.player.attackCooldown = state.player.maxCooldown;
        playShootSound();
      }
    }

    // 5. Coffee Breath (Short range, rapid fire)
    if (state.player.coffeeLevel > 0) {
        if (state.player.coffeeTimer > 0) {
            state.player.coffeeTimer--;
        } else {
            // Fire!
            // Aim at closest enemy or random if none
            let angle = 0;
            if (closestEnemy) {
                angle = Math.atan2(closestEnemy.y - state.player.y, closestEnemy.x - state.player.x);
            } else if (state.player.dx !== 0 || state.player.dy !== 0) {
                angle = Math.atan2(state.player.dy, state.player.dx);
            } else {
                angle = Math.random() * Math.PI * 2;
            }
            
            // Add some randomness to spread
            angle += (Math.random() - 0.5) * 0.5;

            state.projectiles.push({
                id: `coffee-${Math.random()}`,
                x: state.player.x,
                y: state.player.y,
                width: 30,
                height: 30,
                dx: Math.cos(angle) * COFFEE_SPEED,
                dy: Math.sin(angle) * COFFEE_SPEED,
                damage: state.player.damage * 0.6 * state.player.coffeeLevel, // Scales with damage stat
                life: COFFEE_LIFE + (state.player.coffeeLevel * 5),
                pierce: 1 + state.player.coffeeLevel,
                hitIds: [],
                variant: 'STEAM'
            });
            state.player.coffeeTimer = COFFEE_COOLDOWN;
        }
    }

    // 6. Snore Shockwave (AOE Pulse)
    if (state.player.snoreLevel > 0) {
        if (state.player.snoreTimer > 0) {
            state.player.snoreTimer--;
        } else {
            // BOOM
            const nearby = spatialHash.getPotentialColliders({
                x: state.player.x - state.player.snoreRadius,
                y: state.player.y - state.player.snoreRadius,
                width: state.player.snoreRadius * 2,
                height: state.player.snoreRadius * 2
            });
            
            let hitCount = 0;
            nearby.forEach(e => {
                const dist = Math.sqrt(Math.pow(e.x - state.player.x, 2) + Math.pow(e.y - state.player.y, 2));
                if (dist < state.player.snoreRadius + e.width/2 && e.alignment === 'BAD') {
                    e.hp -= state.player.snoreDamage;
                    // Knockback
                    const angle = Math.atan2(e.y - state.player.y, e.x - state.player.x);
                    e.x += Math.cos(angle) * 50;
                    e.y += Math.sin(angle) * 50;
                    hitCount++;
                }
            });

            // Visuals
            for(let i=0; i<8; i++) {
                 const angle = (Math.PI * 2 / 8) * i;
                 if (state.particles.length < MAX_PARTICLES) {
                    state.particles.push({
                        id: `zzz-${Math.random()}`,
                        x: state.player.x,
                        y: state.player.y,
                        width: 20,
                        height: 20,
                        dx: Math.cos(angle) * 3,
                        dy: Math.sin(angle) * 3,
                        life: 40,
                        color: 'white' // Actually rendered as ZZZ in renderer if we add type, but sticking to particles
                    });
                 }
            }
            // Floating Text for Snore
            if (hitCount > 0 && state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                 state.floatingTexts.push({
                     id: `snore-text-${Math.random()}`,
                     x: state.player.x,
                     y: state.player.y - 60,
                     width: 0,
                     height: 0,
                     text: "SNORE!",
                     life: 40,
                     color: '#60a5fa',
                     fontSize: '24px'
                 });
            }

            state.player.snoreTimer = Math.max(60, SNORE_COOLDOWN_BASE - (state.player.snoreLevel * 10));
        }
    }

    // 4b. Aura Attack Logic
    if (state.player.auraLevel > 0) {
        const nearby = spatialHash.getPotentialColliders({
             x: state.player.x - state.player.auraRadius,
             y: state.player.y - state.player.auraRadius,
             width: state.player.auraRadius * 2,
             height: state.player.auraRadius * 2
        });
        
        nearby.forEach(e => {
             const dist = Math.sqrt(Math.pow(e.x - state.player.x, 2) + Math.pow(e.y - state.player.y, 2));
             if (dist < state.player.auraRadius + e.width/2) {
                 if (e.alignment === 'BAD') {
                     e.hp -= state.player.auraDamage;
                 }
             }
        });
    }

    // 4c. Sauce Trail Logic
    if (state.player.sauceLevel > 0) {
        if (state.player.sauceTimer > 0) {
            state.player.sauceTimer--;
        } else {
            state.saucePuddles.push({
                id: Math.random().toString(),
                x: state.player.x + state.player.width/2 - 15,
                y: state.player.y + state.player.height/2 - 15,
                width: 30,
                height: 30,
                life: SAUCE_DURATION,
                damage: SAUCE_BASE_DAMAGE * state.player.sauceLevel
            });
            state.player.sauceTimer = SAUCE_DROP_RATE;
        }
    }

    // 4d. Orbital Logic
    if (state.player.orbitalCount > 0) {
        // Rotate orbitals logic is mainly visual, but we need to check collision in a ring
        // Simplification: Check collision in a ring range around player
        const orbitRadius = 100; 
        const nearby = spatialHash.getPotentialColliders({
             x: state.player.x - orbitRadius - 20,
             y: state.player.y - orbitRadius - 20,
             width: (orbitRadius * 2) + 40,
             height: (orbitRadius * 2) + 40
        });

        nearby.forEach(e => {
             if (e.alignment === 'BAD') {
                 const dist = Math.sqrt(Math.pow(e.x - state.player.x, 2) + Math.pow(e.y - state.player.y, 2));
                 // Allow some thickness to the ring
                 if (dist > orbitRadius - 20 && dist < orbitRadius + 20) {
                     e.hp -= 2; // Fast tick damage
                 }
             }
        });
    }

    // Update Sauce Puddles
    for (let i = state.saucePuddles.length - 1; i >= 0; i--) {
        const sauce = state.saucePuddles[i];
        sauce.life--;
        if (sauce.life <= 0) {
            state.saucePuddles.splice(i, 1);
            continue;
        }
        const nearbyEnemies = spatialHash.getPotentialColliders(sauce);
        nearbyEnemies.forEach(e => {
            // Sauce hurts bad food only
            if (checkCollision(sauce, e) && e.alignment === 'BAD') {
                e.hp -= sauce.damage;
            }
        });
    }

    // 7. Update Projectiles
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.x += p.dx;
      p.y += p.dy;
      p.life--;
      if (p.life <= 0) {
        state.projectiles.splice(i, 1);
        continue;
      }

      // Collision with Enemies (OPTIMIZED)
      const potentialTargets = spatialHash.getPotentialColliders(p);
      
      for (let j = 0; j < potentialTargets.length; j++) {
        const e = potentialTargets[j];
        if (checkCollision(p, e)) {
          
          // Check if already hit this enemy (for piercing)
          if (p.hitIds.includes(e.id)) continue;

          p.hitIds.push(e.id);

          if (e.alignment === 'BAD') {
              e.hp -= p.damage;
              playEnemyHitSound();
              // Damage text
              if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                  state.floatingTexts.push({
                    id: Math.random().toString(),
                    x: e.x,
                    y: e.y,
                    width: 0,
                    height: 0,
                    text: p.damage.toFixed(0),
                    life: 30,
                    color: '#fbbf24', // yellow
                    fontSize: '20px'
                  });
              }
          } else {
              // OH NO! YOU SHOT THE LASAGNA!
              e.hp = 0; // Instant destroy good food if shot
              if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                state.floatingTexts.push({
                  id: Math.random().toString(),
                  x: e.x,
                  y: e.y,
                  width: 0,
                  height: 0,
                  text: "WASTED!",
                  life: 40,
                  color: '#9ca3af', // gray
                  fontSize: '18px'
                });
            }
          }

          if (p.pierce > 0) {
              p.pierce--;
          } else {
              state.projectiles.splice(i, 1);
              break; // Destroy projectile
          }
        }
      }
    }

    // 8. Spawn Enemies / Food
    if (!bossActive && state.stageTime > BOSS_TIME_THRESHOLD) {
        // SPAWN BOSS
        setBossActive(true);
        // Kill all existing small entities
        state.enemies = []; 
        
        // Spawn the Giant Salad
        state.enemies.push({
            id: 'BOSS',
            x: state.player.x + 400,
            y: state.player.y,
            width: BOSS_SIZE,
            height: BOSS_SIZE,
            type: 'BOSS',
            alignment: 'BAD',
            hp: BOSS_HP_BASE * stage,
            maxHp: BOSS_HP_BASE * stage,
            speed: 3 + (stage * 0.5),
            damage: 20 * stage,
            color: 'gold',
            isBoss: true
        });

        if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
            state.floatingTexts.push({
                id: 'BOSS_TEXT',
                x: state.player.x,
                y: state.player.y - 100,
                width: 0,
                height: 0,
                text: "DIET TIME: GIANT SALAD!",
                life: 180,
                color: 'red',
                fontSize: '40px'
            });
        }

    } else if (!bossActive) {
        // Standard Spawning
        const currentSpawnRate = Math.max(10, ENEMY_SPAWN_RATE - Math.floor(state.stageTime / 600));
        // Cap entities
        if (state.frameCount % currentSpawnRate === 0 && state.enemies.length < 150) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.max(window.innerWidth, window.innerHeight) / 1.5 + 100;
            const spawnX = state.player.x + Math.cos(angle) * radius;
            const spawnY = state.player.y + Math.sin(angle) * radius;
            
            const typeRoll = Math.random();
            let eType: Enemy['type'] = 'BROCCOLI';
            let alignment: Enemy['alignment'] = 'BAD';
            let hp = 20 + (state.player.level * 5) + (stage * 20); 
            let speed = 2 + Math.random() + (stage * 0.2);
            let damage = 5 + Math.floor(state.stageTime / 1000) + stage;

            // 30% Chance for Good Food
            if (typeRoll < 0.3) {
                 alignment = 'GOOD';
                 speed = 0; // Food doesn't move usually, or moves very slow? Let's make it drift.
                 speed = 0.5;
                 damage = 0;
                 if (typeRoll < 0.1) eType = 'LASAGNA';
                 else if (typeRoll < 0.2) eType = 'DONUT';
                 else eType = 'PIZZA';
                 hp = 1; // Dies in 1 hit if shot
            } else {
                 // Bad Food
                 alignment = 'BAD';
                 if (typeRoll > 0.8) { eType = 'RAISINS'; hp *= 0.5; speed *= 1.5; } // Fast annoying raisins
                 else if (typeRoll > 0.9) { eType = 'KALE'; hp *= 3; speed *= 0.5; } // Tanky Kale
                 else eType = 'BROCCOLI'; // Standard
            }

            state.enemies.push({
                id: Math.random().toString(),
                x: spawnX,
                y: spawnY,
                width: alignment === 'GOOD' ? 40 : 30,
                height: alignment === 'GOOD' ? 40 : 30,
                type: eType,
                alignment: alignment,
                hp,
                maxHp: hp,
                speed,
                damage,
                color: 'red'
            });
        }
    }

    // 9. Update Enemies / Food Logic
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      
      // Death Check
      if (e.hp <= 0) {
          state.score += (e.isBoss ? 1000 : (e.alignment === 'BAD' ? 10 : 0));
          if (e.alignment === 'BAD') playEnemyDeathSound();
          
          // Spawn Rare Pickup Check (Coffee/Health)
          if (!e.isBoss && e.alignment === 'BAD' && Math.random() < HEALTH_DROP_RATE) {
              state.pickups.push({
                  id: Math.random().toString(),
                  x: e.x,
                  y: e.y,
                  width: 30,
                  height: 30,
                  type: 'HEALTH',
                  value: HEALTH_VALUE,
                  life: PICKUP_LIFETIME
              });
          }

          // Particle Explosion
          const particleCount = e.isBoss ? 20 : 4;
          for(let k=0; k< particleCount; k++) {
            if (state.particles.length < MAX_PARTICLES) {
                state.particles.push({
                        id: Math.random().toString(),
                        x: e.x + Math.random()*e.width,
                        y: e.y + Math.random()*e.height,
                        width: 10,
                        height: 10,
                        dx: (Math.random()-0.5) * 10,
                        dy: (Math.random()-0.5) * 10,
                        life: 30 + Math.random()*20,
                        color: e.alignment === 'GOOD' ? '#fbbf24' : '#166534' // Yellow crumbs or green mush
                });
            }
          }

          if (e.isBoss) {
              // BOSS DEFEATED
              setBossActive(false);
              setStage(prev => prev + 1);
              state.stageTime = 0; 
              state.enemies = []; 
              state.floatingTexts.push({
                id: 'STAGE_CLEAR',
                x: state.player.x,
                y: state.player.y - 100,
                width: 0,
                height: 0,
                text: "DIET OVER! DESSERT TIME!",
                life: 200,
                color: '#34d399', // Green
                fontSize: '50px'
              });
              state.player.hp = state.player.maxHp;
          }

          state.enemies.splice(i, 1);
          continue;
      }

      // Movement
      const angle = Math.atan2(state.player.y - e.y, state.player.x - e.x);
      
      // Good food drifts
      if (e.alignment === 'BAD') {
          // Basic chasing
          let moveX = Math.cos(angle) * e.speed;
          let moveY = Math.sin(angle) * e.speed;
          
          e.x += moveX;
          e.y += moveY;
      } else {
          // Good food drifts
          e.x += (Math.cos(state.frameCount * 0.05 + Number(e.id)) * e.speed);
          e.y += (Math.sin(state.frameCount * 0.05 + Number(e.id)) * e.speed);

          // Magnet logic
          const dist = Math.sqrt(Math.pow(e.x - state.player.x, 2) + Math.pow(e.y - state.player.y, 2));
          if (dist < state.player.magnetRadius) {
              e.x += Math.cos(angle) * (e.speed + 4); // Suck fast
              e.y += Math.sin(angle) * (e.speed + 4);
          }
      }

      // Check collision with player
      if (checkCollision(e, state.player)) {
        if (e.alignment === 'BAD') {
            // HURT LOGIC
            if (!state.player.isDashing && state.frameCount % 30 === 0) { 
                state.player.hp -= e.damage;
                playPlayerDamageSound();
                if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                    state.floatingTexts.push({
                        id: Math.random().toString(),
                        x: state.player.x,
                        y: state.player.y,
                        width: 0,
                        height: 0,
                        text: "YUCK!",
                        life: 40,
                        color: 'red',
                        fontSize: '24px'
                    });
                }
            }
        } else {
            // EAT LOGIC (GOOD FOOD)
            playEatSound();
            // XP Gain
            let xpGain = 20;
            let heal = 5;
            if (e.type === 'LASAGNA') { xpGain = 50; heal = 15; }
            if (e.type === 'DONUT') { xpGain = 30; heal = 8; }
            
            state.player.xp += xpGain;
            state.player.hp = Math.min(state.player.maxHp, state.player.hp + heal);
            
            if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                state.floatingTexts.push({
                    id: Math.random().toString(),
                    x: state.player.x,
                    y: state.player.y - 30,
                    width: 0,
                    height: 0,
                    text: "DELISH!",
                    life: 40,
                    color: '#fbbf24',
                    fontSize: '20px'
                });
            }
            
            // Check level up
            if (state.player.xp >= state.player.nextLevelXp) triggerLevelUp();

            // Remove entity immediately
            state.enemies.splice(i, 1);
            continue;
        }
      }
    }

    // 10. Update Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
       const p = state.particles[i];
       p.x += p.dx;
       p.y += p.dy;
       p.life--;
       if (p.life <= 0) state.particles.splice(i, 1);
    }

    // 11. Update Pickups (Health)
    for (let i = state.pickups.length - 1; i >= 0; i--) {
        const pickup = state.pickups[i];
        pickup.life--;
        if (pickup.life <= 0) {
            state.pickups.splice(i, 1);
            continue;
        }
        
        if (checkCollision(pickup, state.player)) {
            if (state.player.hp < state.player.maxHp) {
                state.player.hp = Math.min(state.player.maxHp, state.player.hp + pickup.value);
                playHealSound();
                if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                    state.floatingTexts.push({
                         id: Math.random().toString(),
                         x: state.player.x,
                         y: state.player.y - 30,
                         width: 0,
                         height: 0,
                         text: `COFFEE! +${pickup.value}`,
                         life: 40,
                         color: '#34d399', // green
                         fontSize: '20px'
                    });
                }
                state.pickups.splice(i, 1);
            }
        }
    }

    // 12. Update Floating Text
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
        state.floatingTexts[i].life--;
        if (state.floatingTexts[i].life <= 0) {
            state.floatingTexts.splice(i, 1);
        }
    }

    // 13. Random Gemini Taunts
    if (Date.now() - lastGarfTime.current > 5000) {
       lastGarfTime.current = Date.now();
       
       if (Math.random() > 0.5) {
            if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                 state.floatingTexts.push({
                     id: Math.random().toString(),
                     x: state.player.x,
                     y: state.player.y - 50,
                     width: 0,
                     height: 0,
                     text: getLocalTaunt(),
                     life: 120,
                     color: '#f97316', 
                     fontSize: '16px'
                 });
            }
       } else {
           getGarfTaunt().then(text => {
             if (state.floatingTexts.length < MAX_FLOATING_TEXTS) {
                 state.floatingTexts.push({
                     id: Math.random().toString(),
                     x: state.player.x,
                     y: state.player.y - 50,
                     width: 0,
                     height: 0,
                     text: text,
                     life: 120,
                     color: '#f97316',
                     fontSize: '16px'
                 });
             }
           });
       }
    }

    // Check Game Over
    if (state.player.hp <= 0) {
       handleGameOver();
    }

    // Force Render
    setRenderTrigger(prev => prev + 1);
    requestRef.current = requestAnimationFrame(update);
  }, [gameState, stage, bossActive]);

  // --- Control Logic ---
  useEffect(() => {
    if (gameState === GameState.PLAYING) {
      requestRef.current = requestAnimationFrame(update);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState, update]);


  const triggerLevelUp = async () => {
     setGameState(GameState.LEVEL_UP);
     playLevelUpSound();
     gameRef.current.keys = {}; // Reset keys
     
     // Create a pool copy and shuffle it
     const shuffled = [...UPGRADE_POOL].sort(() => 0.5 - Math.random());
     // Take top 3 unique options
     const selectedBases = shuffled.slice(0, 3);
     
     const options: Upgrade[] = selectedBases.map(base => ({
         ...base,
         description: 'Loading...',
         apply: (p) => applyUpgrade(base.id, p)
     }));
     
     setCurrentUpgrades(options);

     // Fetch flavor text for them
     const texts: {[key:string]: string} = {};
     await Promise.all(options.map(async (opt) => {
        const flavor = await getUpgradeFlavor(opt.name, opt.stat);
        texts[opt.id] = flavor;
     }));
     setFlavorTexts(texts);
  };

  const handleUpgradeSelect = (upgrade: Upgrade) => {
     const p = gameRef.current.player;
     gameRef.current.player = upgrade.apply(p);
     gameRef.current.player.level++;
     gameRef.current.player.xp = 0;
     gameRef.current.player.nextLevelXp = Math.floor(gameRef.current.player.nextLevelXp * 1.2);
     
     setGameState(GameState.PLAYING);
  };

  const handleGameOver = async () => {
     setGameState(GameState.GAME_OVER);
     stopMusic();
     playGameOverSound();
     const msg = await getGameOverMessage("Diet Food", gameRef.current.player.level);
     setGameOverText(msg);
  };

  const startGame = () => {
     initAudio();
     startMusic();
     // Reset state
     gameRef.current.player.x = GAME_WIDTH / 2;
     gameRef.current.player.y = GAME_HEIGHT / 2;
     gameRef.current.player.hp = PLAYER_BASE_HP;
     gameRef.current.player.level = 1;
     gameRef.current.player.xp = 0;
     gameRef.current.player.nextLevelXp = 100;
     gameRef.current.player.dashCooldownTimer = 0;
     gameRef.current.player.projectileCount = 1;
     gameRef.current.player.piercing = 0;
     gameRef.current.player.auraLevel = 0;
     gameRef.current.player.sauceLevel = 0;
     gameRef.current.player.magnetRadius = 150;
     gameRef.current.player.orbitalCount = 0;
     gameRef.current.player.coffeeLevel = 0;
     gameRef.current.player.snoreLevel = 0;
     gameRef.current.enemies = [];
     gameRef.current.projectiles = [];
     gameRef.current.particles = [];
     gameRef.current.saucePuddles = [];
     gameRef.current.pickups = [];
     gameRef.current.gameTime = 0;
     gameRef.current.stageTime = 0;
     gameRef.current.score = 0;
     setStage(1);
     setBossActive(false);
     setGameState(GameState.PLAYING);
  };

  // --- Rendering ---
  const { player, enemies, projectiles, floatingTexts, particles, saucePuddles, pickups, obstacles, viewport, frameCount } = gameRef.current;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-gray-900 text-white select-none font-sans">
      
      {/* --- Audio Controls --- */}
      <div className="absolute top-4 right-4 z-50 flex gap-2">
          <button 
            onClick={toggleMusic}
            className={`p-2 rounded bg-gray-800 border ${isMusicOn ? 'border-green-500 text-green-500' : 'border-red-500 text-red-500'}`}
            title="Toggle Music"
          >
            🎵
          </button>
          <button 
            onClick={toggleSfx}
            className={`p-2 rounded bg-gray-800 border ${isSfxOn ? 'border-green-500 text-green-500' : 'border-red-500 text-red-500'}`}
            title="Toggle SFX"
          >
            🔊
          </button>
      </div>

      {/* --- Menu Screen --- */}
      {gameState === GameState.MENU && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-orange-900/90 z-50">
          <h1 className="text-6xl font-bold text-orange-400 mb-4 animate-pulse">FAT CAT SURVIVOR</h1>
          <p className="text-2xl mb-8 italic text-center max-w-2xl text-orange-200">{openingText}</p>
          <button 
            onClick={startGame}
            className="px-8 py-4 bg-orange-600 hover:bg-orange-500 text-white rounded-xl font-bold text-2xl shadow-lg transform hover:scale-105 transition-all"
          >
            Start Binge
          </button>
          <p className="mt-4 text-gray-400">Eat Pizza (XP) • Avoid Broccoli (Pain) • Don't shoot the food!</p>
          <p className="mt-1 text-xs text-gray-500">WASD to Move • Space/Shift to Dash</p>
        </div>
      )}

      {/* --- Pause Menu --- */}
      {gameState === GameState.PAUSED && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-50 backdrop-blur-sm">
          <h2 className="text-5xl font-bold text-white mb-8 tracking-widest">FOOD COMA (PAUSED)</h2>
          <div className="flex flex-col gap-4">
             <button 
                onClick={() => setGameState(GameState.PLAYING)}
                className="px-8 py-3 bg-green-600 hover:bg-green-500 text-white rounded-lg font-bold text-xl w-48"
             >
                Wake Up
             </button>
             <button 
                onClick={() => setGameState(GameState.MENU)}
                className="px-8 py-3 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold text-xl w-48"
             >
                Give Up
             </button>
          </div>
          <div className="mt-8 text-gray-400">
             <p>Stats:</p>
             <ul className="text-sm mt-2">
                <li>Weight (Lvl): {player.level}</li>
                <li>Appetite (Dmg): {player.damage}</li>
                <li>Metabolism (Spd): {player.speed.toFixed(1)}</li>
             </ul>
          </div>
        </div>
      )}

      {/* --- Game World --- */}
      {(gameState === GameState.PLAYING || gameState === GameState.LEVEL_UP || gameState === GameState.GAME_OVER || gameState === GameState.PAUSED) && (
        <div className="relative w-full h-full">
            
            {/* Map Floor & Boundary */}
            <div 
                className="absolute pointer-events-none"
                style={{
                    width: `${GAME_WIDTH}px`,
                    height: `${GAME_HEIGHT}px`,
                    transform: `translate3d(${-viewport.x}px, ${-viewport.y}px, 0)`,
                    ...MAP_STYLE,
                    boxShadow: '0 0 100px 20px rgba(0,0,0,0.5)', // Shadow indicating world edge
                    border: '4px dashed #7c2d12', // orange-900 dashed border
                    willChange: 'transform',
                }}
            >
                 {/* Inner border for extra visibility */}
                <div className="absolute inset-0 border-[20px] border-orange-900/10 pointer-events-none"></div>
            </div>

            {/* Entities Container moving with viewport */}
             <div 
                className="absolute top-0 left-0 pointer-events-none"
                style={{
                    width: `${GAME_WIDTH}px`,
                    height: `${GAME_HEIGHT}px`,
                    transform: `translate3d(${-viewport.x}px, ${-viewport.y}px, 0)`,
                    willChange: 'transform',
                }}
            >
                {saucePuddles.map(s => <EntityRenderer key={s.id} entity={s} type="SAUCE" viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />)}
                {pickups.map(p => <EntityRenderer key={p.id} entity={p} type="PICKUP" viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />)}
                {obstacles.map(o => <EntityRenderer key={o.id} entity={o} type="OBSTACLE" viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />)}
                <EntityRenderer entity={player} type="PLAYER" viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />
                {enemies.map(e => <EntityRenderer key={e.id} entity={e} type="ENEMY" viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />)}
                {projectiles.map(p => <EntityRenderer key={p.id} entity={p} type="PROJECTILE" viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />)}
                {particles.map(p => <EntityRenderer key={p.id} entity={p} type={p.color.includes('green') ? 'PARTICLE' : 'XP'} viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />)}
                {floatingTexts.map(t => <EntityRenderer key={t.id} entity={t} type="TEXT" viewportX={viewport.x} viewportY={viewport.y} timestamp={frameCount} />)}
            </div>

            {/* HUD */}
            <div className="absolute top-4 left-4 z-40 flex flex-col gap-2">
                <div className="text-2xl font-bold text-orange-400">WEIGHT: {10 + player.level} LBS</div>
                <div className="w-64 h-4 bg-gray-800 border-2 border-gray-600 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500" style={{ width: `${(player.xp / player.nextLevelXp) * 100}%` }}></div>
                </div>
                
                {/* Dash Bar */}
                <div className="flex items-center gap-2">
                   <span className="text-sm font-bold text-orange-300">NAP METER</span>
                   <div className="w-32 h-2 bg-gray-800 border border-gray-600 rounded-full overflow-hidden">
                       <div 
                         className="h-full bg-yellow-400 transition-all duration-75"
                         style={{ width: `${Math.max(0, (1 - player.dashCooldownTimer / player.dashMaxCooldown) * 100)}%` }}
                       ></div>
                   </div>
                </div>

                <div className="text-white text-sm">Calories: {gameRef.current.score}</div>
                <div className="text-red-500 font-bold text-sm">DIET DAY {stage}</div>
            </div>
            
            {/* Boss Timer Warning */}
             {!bossActive && gameRef.current.stageTime > BOSS_TIME_THRESHOLD - 600 && gameRef.current.stageTime % 60 < 30 && (
                <div className="absolute top-20 w-full text-center text-green-600 font-bold text-4xl animate-pulse z-50 drop-shadow-md bg-white/20">
                    SALAD APPROACHING
                </div>
             )}
        </div>
      )}

      {/* --- Level Up Modal --- */}
      {gameState === GameState.LEVEL_UP && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50 backdrop-blur-sm">
            <div className="max-w-4xl w-full p-8">
                <h2 className="text-4xl text-center text-orange-400 mb-8 font-bold">SNACK TIME!</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {currentUpgrades.map((u, idx) => (
                        <button 
                            key={idx}
                            onClick={() => handleUpgradeSelect(u)}
                            className="bg-gray-800 hover:bg-gray-700 border-2 border-orange-500 rounded-xl p-6 flex flex-col items-center text-center transition-all transform hover:-translate-y-2"
                        >
                            <div className="text-5xl mb-4">🌭</div>
                            <h3 className="text-xl font-bold text-white mb-2">{u.name}</h3>
                            <p className="text-gray-400 text-sm italic mb-4">"{flavorTexts[u.id] || 'Garf pondering...'}"</p>
                            <span className="bg-gray-900 px-3 py-1 rounded text-xs text-orange-300 uppercase tracking-wider">
                                {u.rarity}
                            </span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
      )}

      {/* --- Game Over Modal --- */}
      {gameState === GameState.GAME_OVER && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-900/90 z-50">
            <div className="text-8xl mb-4">🥦</div>
            <h2 className="text-5xl font-bold text-white mb-2">DIET SUCCESSFUL</h2>
            <p className="text-lg text-gray-300 mb-2">(You starved)</p>
            <p className="text-xl text-orange-200 italic mb-8 max-w-lg text-center">"{gameOverText || 'I hate Mondays.'}"</p>
            <div className="text-2xl text-white mb-8">Final Calories: {gameRef.current.score}</div>
            <button 
                onClick={() => setGameState(GameState.MENU)}
                className="px-8 py-3 bg-white text-red-900 font-bold rounded-lg text-xl hover:bg-gray-200"
            >
                Binge Again
            </button>
        </div>
      )}
    </div>
  );
}
