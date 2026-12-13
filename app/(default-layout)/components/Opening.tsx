'use client'

import type { ReactNode } from 'react'
import WorldControls from './WorldControls'
import styles from './Opening.module.css'

// Only the block at the top counts as a panel when the camera finds
// its shot. Empty space between it and the link belongs to the world.
export default function Opening({ title, below, to, children }: {
    title: string
    below: string
    to: string
    children?: ReactNode
}) {
    return (
        <div className={styles.opening}>
            <div className={styles.block} data-world-title>
                <h1 className={children ? styles.name : styles.title}>{title}</h1>
                {children}
                <WorldControls />
            </div>
            <a className={styles.more} href={`#${to}`}>
                <svg aria-hidden="true" width="14" height="12" viewBox="0 0 7 6" shapeRendering="crispEdges">
                    <path fill="currentColor" d="M0 1h1v1H0zm1 1h1v1H1zm1 1h1v1H2zm1 1h1v1H3zm1-1h1v1H4zm1-1h1v1H5zm1-1h1v1H6z" />
                </svg>
                {below}
            </a>
        </div>
    )
}
