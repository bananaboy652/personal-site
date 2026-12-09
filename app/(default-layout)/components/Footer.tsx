'use client'

import styles from "./Footer.module.css"
import Image from "next/image"
import Link from "next/link"
import ContactWidget from "./ContactWidget"
import HomeLink, { SectionLink } from "./HomeLink"

export default function Footer(){

    const currentDate = new Date()

    const currentYear = currentDate.getFullYear()

    return(
        <>
        <footer className={styles.slab}>
        <div className={styles.main}>
            <div className={styles.UpperContent}>
                <div className={styles.ContactContainer}>
                    <h1 className={styles.h1}>Contact me<span className={styles.Highlight}>!</span></h1>
                    <h3 className={styles.h4}>{"I'm never too busy for a quick chat :)"}</h3>
                    <div className={styles.ContactWidgetf}><ContactWidget /></div>
                </div>
                <div className={styles.PagesContainer}>
                    <div className={styles.Collumn}>
                        <h2 className={styles.h2}><HomeLink>✨ About me</HomeLink></h2>
                        <h2 className={styles.h2}><SectionLink section="project">💻 Projects</SectionLink></h2>
                        <h2 className={styles.h2}><SectionLink section="tools">🛠️ Tools</SectionLink></h2>
                        <h2 className={styles.h2}><SectionLink section="experience">🧠 Experience</SectionLink></h2>
                    </div>
                    <div className={styles.Collumn}>
                        <h2 className={styles.h2}><Link href="/games">🎮 Video games</Link></h2>
                        <h2 className={styles.h2}><Link href="/media">🍿 Media</Link></h2>
                    </div>
                </div>
            </div>
            <div className={styles.LowerContent}>
                <div className={styles.NoIdea}>
                    <Image
                        src="/images/bisexualheart.png"
                        alt="bisexual heart emoji"
                        className={styles.Heart}
                        width={12}
                        height={12}
                    />
                    <h3 className={styles.h3}>I have no idea what I'm doing</h3>
                    <Image
                        src="/images/bisexualheart.png"
                        alt="bisexual heart emoji"
                        className={styles.Heart}
                        width={20}
                        height={20}
                    />
                </div>
                <h3 className={styles.h3}>Copyright © Will Donnelly {currentYear}, all rights reserved.</h3>
            </div>
        </div>
        </footer>
        </>
    )
}
