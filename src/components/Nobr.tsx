import { Fragment } from "react";

/** Keeps hyphenated words ("Window-Sill", "Tree-Hugger") whole, so a title never breaks at its hyphen. */
export function Nobr({ text }: { text: string }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          {w.includes("-") ? <span className="whitespace-nowrap">{w}</span> : w}
        </Fragment>
      ))}
    </>
  );
}
