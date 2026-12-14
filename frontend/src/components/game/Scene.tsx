/* The place a screen happens in: an illustrated room (generated art, batch listed and
 * approved first: tools/brand/generate_home_art.py), a shaft of sun that breathes, and motes
 * of light drifting through it. Decorative, so it is hidden from assistive tech and nothing
 * in it takes a pointer. Text never sits straight on a scene: it sits on a plate. */
export type SceneName = "lobby";

export function Scene({ name }: { name: SceneName }) {
  return (
    <div className="gm-scene" data-scene={name} aria-hidden="true">
      <div className="gm-scene__art" />
      <div className="gm-scene__ray" />
      <div className="gm-scene__motes"><i /><i /><i /><i /><i /><i /><i /></div>
      <div className="gm-scene__shade" />
    </div>
  );
}
