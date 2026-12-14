'use client'

// components/TypewriterText.tsx
import React from 'react';
import { useTypewriter } from 'react-simple-typewriter';
import styles from './TypewriterText.module.css';

interface TypewriterTextProps {
  text: string;
  /** A word in `text` that stays in the accent colour once typed. */
  accent?: string;
}

const TypewriterText: React.FC<TypewriterTextProps> = ({ text, accent }) => {
  const [typed] = useTypewriter({
    words: [text],
    loop: 1,
    typeSpeed: 70,
  });
  const done = typed === text;

  const from = accent ? text.indexOf(accent) : -1;
  const to = accent && from >= 0 ? from + accent.length : -1;
  // The letter just typed is lit, and so is the accent word.
  const lit = (i: number) => i === typed.length - 1 || (i >= from && i < to);

  const runs: { lit: boolean; text: string }[] = [];
  for (let i = 0; i < typed.length; i++) {
    const last = runs[runs.length - 1];
    if (last && last.lit === lit(i)) last.text += typed[i];
    else runs.push({ lit: lit(i), text: typed[i] });
  }

  return (
    <div className={styles.typewriter}>
      <div className={styles.full}>
        {from < 0 ? text : <>{text.slice(0, from)}<span className={styles.lit}>{text.slice(from, to)}</span>{text.slice(to)}</>}
      </div>
      <div className={styles.typing} aria-hidden>
        {runs.map((run, i) => (
          <span key={i} className={run.lit ? styles.lit : undefined}>{run.text}</span>
        ))}
        {/* Remounted when the line is done, to blink twice more from the start and stay off. */}
        <span key={done ? 'done' : 'typing'} className={`${styles.cursor} ${done ? styles.done : ''}`}>|</span>
        {/* Let the browser balance the finished line while it types. */}
        <span className={styles.remaining}>{text.slice(typed.length)}</span>
      </div>
    </div>
  );
};

export default TypewriterText;
