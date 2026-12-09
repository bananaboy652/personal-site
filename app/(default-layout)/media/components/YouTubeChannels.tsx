import React, { useEffect, useState } from 'react';
import styles from './YouTubeChannels.module.css';
import { LinkPreview } from '@/app/(default-layout)/components/link-preview';

interface ChannelData {
  channelId: string;
  channelName: string;
  channelImage: string;
}

const YouTubeChannels: React.FC = () => {
  const [channelsData, setChannelsData] = useState<ChannelData[]>([]);

  useEffect(() => {
    let dead = false;
    const fetchChannelData = async () => {
      try {
        const res = await fetch('/api/youtube');
        if (!res.ok) return;
        const data = (await res.json()) as { channels?: ChannelData[] };
        if (!dead && Array.isArray(data.channels)) setChannelsData(data.channels);
      } catch {
        /* offline or unavailable */
      }
    };

    fetchChannelData();
    return () => { dead = true; };
  }, []);

  return (
    <div className={styles.main}>
      {channelsData.map((channel, index) => (
        <div key={index} className={styles.channel}>
          <LinkPreview url={`https://www.youtube.com/channel/${channel.channelId}`}>
            <img className={styles.Icon} src={channel.channelImage} alt={`${channel.channelName} profile`} />
          </LinkPreview>
          <LinkPreview className={styles.Link} url={`https://www.youtube.com/channel/${channel.channelId}`}><h3>{channel.channelName}</h3></LinkPreview>
        </div>
      ))}
      <div className={styles.Spacer}></div>
    </div>
  );
};

export default YouTubeChannels;
