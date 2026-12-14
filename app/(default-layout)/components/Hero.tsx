'use client'

import styles from "./Hero.module.css"
import ContactWidget from "./ContactWidget"
import Opening from "./Opening"
import TypewriterText from "./TypewriterText"

export default function Hero() {
    return (
        <Opening title="Will Donnelly" below="About me" to="about">
            <div className={styles.titlecard_h2}>
                <TypewriterText text="Building the future, one byte at a time." accent="byte" />
            </div>
            <ContactWidget />
        </Opening>
    )
}
