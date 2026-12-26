/* =====================================================================
   SHOP CONTENT (side panel categories + their flyout lists)
   Each category is one row in the side panel's SHOP block; clicking it
   slides out a list of its items. Edit here to add or move items.

   Fields
     id        Matches data-shop-cat on the category's button in index.html.
               ("VIEW ALL ASSETS" uses data-shop-cat="all" and lists every category.)
     title     Shown at the top of the flyout.
     items     In display order:
                 name   Item name.
                 url    Its itch.io page (opens in a new tab).
                 image  Cover image (630 x 500 shape).
                 free   Optional. true shows a FREE tag and "GET FREE".
   ===================================================================== */

export const shopCategories = [
  {
    id: 'characters',
    title: 'CHARACTER ASSETS',
    items: [
      { name: 'Character Sprite Pack', url: 'https://alexpixels.itch.io/pixel-champions', image: '/assets/coverimage-pc1.png', free: true },
      { name: 'NPCs & Props', url: 'https://alexpixels.itch.io/pixel-champions-npcs-props', image: '/assets/coverimage-npc.png' },
      { name: 'Side View Battle Sprites', url: 'https://alexpixels.itch.io/pixel-champions-ii-side-view', image: '/assets/coverimage-PC2.png' },
      { name: 'Top View Pack', url: 'https://alexpixels.itch.io/pixelchampionsii-overworld', image: '/assets/coverimage-pc2-topviewpack.png' },
      { name: 'Face Pack', url: 'https://alexpixels.itch.io/pixelchampionsii-facepack', image: '/assets/coverimage-pc2-facepack.png' },
    ],
  },
  {
    id: 'enemies',
    title: 'ENEMIES ASSETS',
    items: [
      { name: 'Side View Enemy Pack', url: 'https://alexpixels.itch.io/enemy-pack-pixel-champions', image: '/assets/enemy-cover.png' },
    ],
  },
  {
    id: 'tilesets',
    title: 'TILESET ASSETS',
    items: [
      { name: 'Iron Airship Tileset', url: 'https://alexpixels.itch.io/iron-airship', image: '/assets/CoverImage-Airship.png' },
      { name: 'Ivory Castle Tileset', url: 'https://alexpixels.itch.io/castle-tileset', image: '/assets/CoverImage-Castle.png' },
      { name: 'Antiquity Tileset', url: 'https://alexpixels.itch.io/antiquity-tileset', image: '/assets/CoverImage-Antiquity.png' },
      { name: 'World Map Tileset', url: 'https://alexpixels.itch.io/world-map-tileset', image: '/assets/coverimage-WorldMap.png' },
      { name: 'Town Interior Tileset', url: 'https://alexpixels.itch.io/interior-town', image: '/assets/towninterior-cover.png' },
    ],
  },
  {
    id: 'other',
    title: 'OTHER ASSETS',
    items: [
      { name: 'JRPG Pixel Icon Pack', url: 'https://alexpixels.itch.io/jrpg-pixel-icon-pack', image: '/assets/coverimage-pixel-icons.png' },
    ],
  },
];
