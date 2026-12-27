// lib/glossary-presets.js - TransChat v2.1.0 Curated Zero-Kanji Glossary Preset Packs
(function (global) {
  'use strict';

  const PACKS = [
    {
      id: 'vtuber_stream',
      name: 'VTuber & Stream',
      description: 'Livestream, karaoke, clip & VTuber agency terms',
      entries: {
        '生配信': 'livestream',
        '配信者': 'streamer',
        '初配信': 'debut stream',
        '歌枠': 'karaoke stream',
        '雑談': 'chatting stream',
        '初見': 'first-time viewer',
        'スパチャ': 'SuperChat',
        '切り抜き': 'clip',
        'アーカイブ': 'VOD',
        'メン限': 'members-only',
        'コラボ': 'collab',
        'ホロライブ': 'hololive',
        'にじさんじ': 'Nijisanji',
        'ぶいすぽ': 'VSPO!',
        '耐久': 'endurance stream',
        '同時視聴': 'watchalong',
        'おつかれ': 'good work'
      }
    },
    {
      id: 'wuwa',
      name: 'Wuthering Waves',
      description: 'Official character names, quests & franchise terms',
      entries: {
        '鳴潮': 'Wuthering Waves',
        '漂泊者': 'Rover',
        '潮汐任務': 'Main Quest',
        '伴星任務': 'Companion Story',
        '共鳴者': 'Resonator',
        '音骸': 'Echo',
        '星声': 'Astrite',
        '集音': 'Convene',
        '今汐': 'Jinhsi',
        '長離': 'Changli',
        'ショアキーパー': 'Shorekeeper',
        'ツバキ': 'Camellya',
        'カルロッタ': 'Carlotta',
        'ロココ': 'Roccia',
        'フィービー': 'Phoebe',
        'ブラント': 'Brant',
        'カンタレラ': 'Cantarella',
        'ザンニ': 'Zani',
        'シャコンヌ': 'Ciaccona',
        'カルテジア': 'Cartethyia',
        'ネオユニオン': 'New Federation'
      }
    },
    {
      id: 'gacha_rpg',
      name: 'Anime RPG & Gacha',
      description: 'Gacha slang & popular anime RPG titles',
      entries: {
        'ガチャ': 'gacha',
        '天井': 'pity',
        'すり抜け': 'lost 50/50',
        '完凸': 'max dupes',
        '無課金': 'F2P',
        '微課金': 'low spender',
        '廃課金': 'whale',
        'アプデ': 'update',
        'メンテ': 'maintenance',
        '原神': 'Genshin Impact',
        '崩壊スターレイル': 'Honkai: Star Rail',
        'ゼンレスゾーンゼロ': 'Zenless Zone Zero',
        'ブルアカ': 'Blue Archive',
        'リセマラ': 'reroll'
      }
    },
    {
      id: 'anime_music',
      name: 'Anime & Vocaloid',
      description: 'Covers, Vocaloid singers & anime discussion terms',
      entries: {
        '歌ってみた': 'cover song',
        '弾いてみた': 'instrumental cover',
        '踊ってみた': 'dance cover',
        'ボカロ': 'Vocaloid',
        '初音ミク': 'Hatsune Miku',
        '重音テト': 'Kasane Teto',
        'アニソン': 'anime song',
        '最終回': 'final episode',
        'ネタバレ': 'spoiler',
        '考察': 'theory'
      }
    }
  ];

  const PACK_MAP = Object.fromEntries(PACKS.map((p) => [p.id, p]));

  global.TransChatGlossaryPresets = Object.freeze({
    PACKS,
    PACK_MAP
  });
})(globalThis);
