
import React from 'react';
import { Entity, Player, Enemy, Projectile, FloatingText, Particle, SaucePuddle, Pickup, Obstacle } from '../types';
import { SPRITES, PLAYER_SIZE } from '../constants';

interface Props {
  entity: Entity | Player | Enemy | Projectile | FloatingText | Particle | SaucePuddle | Pickup | Obstacle;
  type: 'PLAYER' | 'ENEMY' | 'PROJECTILE' | 'TEXT' | 'PARTICLE' | 'XP' | 'SAUCE' | 'PICKUP' | 'OBSTACLE' | 'ORBITAL';
  viewportX: number;
  viewportY: number;
  timestamp: number; // Needed to force re-render for mutable entities
}

const EntityRenderer: React.FC<Props> = ({ entity, type, viewportX, viewportY, timestamp }) => {
  // Use world coordinates directly. The parent container handles the camera offset.
  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${entity.x}px`,
    top: `${entity.y}px`,
    width: `${entity.width}px`,
    height: `${entity.height}px`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  };

  // Add visual pop with drop shadow for most entities
  const popStyle = "filter drop-shadow-md";

  if (type === 'PLAYER') {
    const player = entity as Player;
    const isDashing = player.isDashing;
    const flip = player.dx < 0 ? 'scaleX(-1)' : '';
    
    const innerStyle = {
        transform: flip,
        opacity: isDashing ? 0.7 : 1,
        filter: isDashing ? 'blur(2px) brightness(1.5)' : 'drop-shadow(0 4px 6px rgba(0,0,0,0.3))',
        transition: 'transform 0.1s'
    };

    return (
      <>
        {/* Lasagna Aura Visual */}
        {player.auraLevel > 0 && (
            <div 
                style={{
                    position: 'absolute',
                    left: `${player.x + (player.width/2) - player.auraRadius}px`,
                    top: `${player.y + (player.height/2) - player.auraRadius}px`,
                    width: `${player.auraRadius * 2}px`,
                    height: `${player.auraRadius * 2}px`,
                    borderRadius: '50%',
                    border: '2px dashed rgba(255, 100, 0, 0.5)',
                    backgroundColor: 'rgba(255, 165, 0, 0.1)',
                    zIndex: 19,
                    pointerEvents: 'none',
                }}
                className="animate-spin-slow" 
            >
            </div>
        )}
        {/* Orbitals (Pizza Cutters) */}
        {player.orbitalCount > 0 && Array.from({ length: player.orbitalCount }).map((_, i) => {
             const rotationSpeed = 2000; // ms per rotation
             const radius = 100;
             const angleOffset = ((360 / player.orbitalCount) * i) + (timestamp * 2); // Use timestamp to rotate visual
             return (
                 <div
                    key={`orb-${i}`}
                    style={{
                        position: 'absolute',
                        left: `${player.x + player.width/2}px`,
                        top: `${player.y + player.height/2}px`,
                        width: 0,
                        height: 0,
                        zIndex: 21,
                    }}
                 >
                     <div 
                        className="absolute flex items-center justify-center text-2xl"
                        style={{
                            width: '30px',
                            height: '30px',
                            // Manual rotation calculation using timestamp passed from loop
                            transform: `rotate(${angleOffset}deg) translate(${radius}px) rotate(-${angleOffset}deg)`,
                        }}
                     >
                         <div className="animate-spin">
                             🔪
                         </div>
                     </div>
                 </div>
             )
        })}

        <div style={{ ...style, zIndex: 20 }}>
            <div style={innerStyle} className="text-5xl w-full h-full flex items-center justify-center relative">
                {SPRITES.PLAYER}
                 {/* Health Bar */}
                <div className="absolute -top-4 left-0 w-full h-1.5 bg-gray-700 rounded overflow-hidden opacity-100 blur-none">
                    <div 
                        className="h-full bg-green-500 transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(0, (player.hp / player.maxHp) * 100))}%` }}
                    />
                </div>
            </div>
        </div>
      </>
    );
  }

  if (type === 'ENEMY') {
    const enemy = entity as Enemy;
    let sprite = SPRITES.PIZZA;
    if (enemy.type === 'PIZZA') sprite = SPRITES.PIZZA;
    if (enemy.type === 'LASAGNA') sprite = SPRITES.LASAGNA;
    if (enemy.type === 'DONUT') sprite = SPRITES.DONUT;
    if (enemy.type === 'BROCCOLI') sprite = SPRITES.BROCCOLI;
    if (enemy.type === 'KALE') sprite = SPRITES.KALE;
    if (enemy.type === 'RAISINS') sprite = SPRITES.RAISINS;
    if (enemy.type === 'BOSS') sprite = SPRITES.BOSS;

    const isGood = enemy.alignment === 'GOOD';

    return (
      <div style={{ ...style, zIndex: enemy.type === 'BOSS' ? 25 : 10 }}>
        <div className={`flex items-center justify-center w-full h-full ${enemy.type === 'BOSS' ? 'text-[150px]' : 'text-3xl'} ${popStyle}`}>
            <div className={isGood ? "animate-bounce drop-shadow-lg" : "animate-pulse"}>
                {sprite}
            </div>
        </div>
        {/* Good food gets a subtle glow */}
        {isGood && (
            <div className="absolute inset-0 rounded-full bg-yellow-400 opacity-20 blur-md -z-10"></div>
        )}
        {enemy.type === 'BOSS' && (
             <div className="absolute -top-10 left-0 w-full h-6 bg-black border-2 border-red-900 rounded overflow-hidden z-30">
                <div className="h-full bg-red-600" style={{ width: `${(enemy.hp / enemy.maxHp) * 100}%` }}></div>
             </div>
        )}
      </div>
    );
  }

  if (type === 'PROJECTILE') {
    const proj = entity as Projectile;
    return (
      <div style={{ ...style, zIndex: 15 }}>
         <div className={`text-2xl ${popStyle}`}>
            {proj.variant === 'STEAM' ? SPRITES.STEAM : SPRITES.PROJECTILE}
         </div>
      </div>
    );
  }

  if (type === 'XP') {
     return (
      <div style={{ ...style, zIndex: 5 }}>
          <div className="text-xl animate-bounce drop-shadow">{SPRITES.XP}</div>
      </div>
     )
  }

  if (type === 'PICKUP') {
     const pickup = entity as Pickup;
     const opacity = Math.min(1, pickup.life / 60);
     return (
      <div style={{ ...style, zIndex: 6 }}>
          <div style={{ opacity }} className="text-3xl animate-bounce drop-shadow-lg">{SPRITES.HEALTH}</div>
      </div>
     )
  }

  if (type === 'SAUCE') {
      const sauce = entity as SaucePuddle;
      const opacity = Math.min(1, sauce.life / 30);
      return (
        <div style={{ ...style, zIndex: 4 }}>
             <div style={{ opacity }} className="text-2xl transform scale-125">{SPRITES.SAUCE}</div>
        </div>
      )
  }

  if (type === 'OBSTACLE') {
      const obs = entity as Obstacle;
      let sprite = SPRITES.CHAIR;
      if (obs.type === 'PLANT') sprite = SPRITES.PLANT;
      if (obs.type === 'TRASH') sprite = SPRITES.TRASH;

      return (
          <div style={{ ...style, zIndex: 11 }}>
              <div className={`text-4xl ${popStyle}`}>{sprite}</div>
          </div>
      )
  }

  if (type === 'TEXT') {
    const text = entity as FloatingText;
    return (
      <div 
        style={{ 
            ...style, 
            zIndex: 30, 
            color: text.color, 
            fontSize: text.fontSize,
            textShadow: '2px 2px 0 #000',
            animation: 'floatUp 1s ease-out forwards',
            fontWeight: '900'
        }} 
      >
        {text.text}
      </div>
    );
  }

  return null;
};

export default React.memo(EntityRenderer);
