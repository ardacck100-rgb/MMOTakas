import { useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { Media } from '@/api/types';
import { colors } from '@/theme';

function VideoItem({ url, width, height }: { url: string; width: number; height: number }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
  });
  return <VideoView player={player} style={{ width, height, backgroundColor: '#000' }} nativeControls contentFit="contain" />;
}

/** Yatay kaydırmalı medya galerisi (görsel + video) — sadece görünen öğe render edilir */
export function Gallery({ media, height = 320 }: { media: Media[]; height?: number }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  return (
    <View>
      <FlatList
        data={media}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(m, i) => m.url + i}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) =>
          item.type === 'VIDEO' ? (
            Math.abs(i - index) <= 0 ? <VideoItem url={item.url} width={width} height={height} /> : <View style={{ width, height, backgroundColor: '#000' }} />
          ) : (
            <Image source={{ uri: item.url }} placeholder={item.thumbUrl ? { uri: item.thumbUrl } : undefined} style={{ width, height }} contentFit="cover" transition={200} cachePolicy="memory-disk" />
          )
        }
        initialNumToRender={1}
        windowSize={3}
      />
      {media.length > 1 && (
        <View style={styles.dots}>
          {media.map((_, i) => (
            <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { position: 'absolute', bottom: 14, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotActive: { width: 18, backgroundColor: colors.primaryLight },
});
