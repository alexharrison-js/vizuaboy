import terrain from './terrain.js';
import orbit from './orbit.js';
import particles from './particles.js';
import minimal from './minimal.js';

export default function hybrid(ctx) {
  terrain(ctx);
  orbit(ctx);
  particles(ctx);
  minimal(ctx);
}