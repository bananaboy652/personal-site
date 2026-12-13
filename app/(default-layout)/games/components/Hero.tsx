'use client'

import styles from './Hero.module.css';
import React from 'react';

import SteamHours from './SteamHours';
import SteamProfileCard from './SteamProfileCard';
import Opening from '../../components/Opening';

export default function Hero(){

    return(
        <>
            <Opening title="My Favourite Games" below="Games list" to="games" />
            <div id="games" data-below className={styles.SteamContent}>
                <SteamProfileCard steamid="76561198136358808" />
                <div className={styles.Counter}>
                    <div className={styles.CounterLine}>
                        <SteamHours />
                        <h2 className={styles.Hours}>Hours</h2>
                    </div>
                    <h2>And counting...</h2>
                </div>
            </div>
            <div className={styles.PageDescription}>
                <p>I probably play far far far too many games, but to me they are the highest art form.
                    Below is a tier list of some of my favourites. If you have any interest in gaming at all,
                    then I strongly recommend each and every game on this list. Most of these can be found on
                    Steam, but I recommend the Ryujinx/Dolphin emulators for those made by Nintendo.
                </p>
            </div>
        </>
    )
}
