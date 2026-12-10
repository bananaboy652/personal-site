'use client'

import styles from "./Hero.module.css"
import ContactWidget from "./ContactWidget"
import WorldControls from "./WorldControls"
import TypewriterText from "./TypewriterText"
import Link from "next/link"
import { useState } from "react"

export default function Hero(){

    return(
    <div className={styles.main}>
        {/* The title block. The world behind the page measures it (data-world-title)
            to know how much of the window the page's name takes up. */}
        <div className={styles.titlecard} data-world-title>
            <h1>Will Donnelly</h1>
            <div className={styles.titlecard_h2}>
                <TypewriterText text="Building the future, one byte at a time." accent="byte" />
            </div>
            <ContactWidget />
            {/* Play, full screen and sound: the way into the world behind the page. */}
            <WorldControls />
            {/* <Link href="/this-is-satire">
            <div className={styles.VCButton}>
                <div className={styles.VCButtonFrame}>
                    <div className={styles.VCButtonDot} />
                </div>
                <p>I am a venture capitalist</p>
            </div>
            </Link> */}
        </div>
    </div>
    )
}