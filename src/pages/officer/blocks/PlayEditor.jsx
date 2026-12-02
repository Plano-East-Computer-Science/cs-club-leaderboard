/**
 * Play block payload (launch C1): which daily game the room plays live and
 * for how long. The puzzle is picked when the host starts it, never here.
 */
import { Field } from '../../../ui/index.js';
import { PLAY_GAMES } from '../../../../shared/session-templates.js';
import { gameBySlug } from '../../../../shared/next/play/core.js';
import './blocks.css';

export default function PlayEditor({ value, onChange, blockMinutes }) {
  const v = { game: PLAY_GAMES[0], minutes: 3, ...value };
  const set = (patch) => onChange({ ...v, ...patch });
  const short = Number(blockMinutes) > 0 && Number(v.minutes) > Number(blockMinutes);
  return (
    <fieldset className="bk">
      <legend className="ui-label">Play live</legend>
      <div className="bk-row">
        <Field as="select" label="Game" value={v.game} onChange={(e) => set({ game: e.target.value })} helper={gameBySlug(v.game)?.blurb}>
          {PLAY_GAMES.map((g) => <option key={g} value={g}>{gameBySlug(g).name}</option>)}
        </Field>
        <Field label="Minutes to play" type="number" min={1} max={15} value={v.minutes} onChange={(e) => set({ minutes: e.target.value })} helper="A puzzle from the practice pool, never the daily one." />
      </div>
      {short && <p className="bk-warn" role="status">The game runs {v.minutes} minutes but the block has {blockMinutes}.</p>}
    </fieldset>
  );
}
