import { MapSchema, Schema, type } from '@colyseus/schema';

export class PlayerState extends Schema {
  @type('string') sessionId = '';
  @type('string') username = 'Player';
  @type('number') x = 480;
  @type('number') y = 320;
  @type('number') vx = 0;
  @type('number') vy = 0;
  @type('number') angle = 0;
  @type('number') health = 100;
  @type('number') maxHealth = 100;
  @type('number') score = 0;
  @type('number') kills = 0;
  @type('number') deaths = 0;
  @type('boolean') ready = true;
  @type('boolean') connected = true;
  @type('boolean') alive = true;
  @type('string') color = '#6366f1';
}

export class ProjectileState extends Schema {
  @type('string') id = '';
  @type('string') ownerId = '';
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') vx = 0;
  @type('number') vy = 0;
}

export class ArenaState extends Schema {
  @type('string') roomCode = '';
  @type('string') phase: 'waiting' | 'active' | 'finished' = 'waiting';
  @type('boolean') isPrivate = false;
  @type('number') timeRemaining = 120;
  @type('number') arenaWidth = 1200;
  @type('number') arenaHeight = 760;
  @type('string') winnerUsername = '';
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: ProjectileState }) projectiles = new MapSchema<ProjectileState>();
}
