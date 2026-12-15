/* The red LED queue board over the kiosk: NEXT UP and the picked number, the waiting and seen
 * tallies for the lens, and the lens's name. It is the status that announces a pick; during a
 * call it reads NOW CALLING and blinks twice (under three flashes a second, waiting.css). */
export function Board({ num, calling, waiting, seen, lens }: {
  num: number | undefined;
  calling: boolean;
  waiting: number;
  seen: number;
  lens: string;
}) {
  return (
    <div className="wr-board" role="status" data-calling={calling || undefined} data-testid="board">
      <span className="wr-board__label">{calling ? "Now calling" : "Next up"}</span>
      <span className="wr-board__num" data-testid="board-num">
        {num ? <span>{num}</span> : <><span aria-hidden="true">----</span><span className="gm-sr">nobody yet</span></>}
      </span>
      <span className="wr-board__tally">
        <b>{waiting}</b> waiting<br />
        <i className="wr-seen" aria-hidden="true"> · </i>
        <span className="wr-seen"><b>{seen}</b> seen</span>
      </span>
      <span className="wr-board__lens" data-testid="board-lens">{lens}</span>
    </div>
  );
}
