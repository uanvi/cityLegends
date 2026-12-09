// Прості сторінки («Про проєкт», 404): лише шрифти й стилі — без сцен прокрутки й без JS-анімацій.
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/cyrillic-500.css';
import '@fontsource/cormorant-garamond/cyrillic-500-italic.css';
import '@fontsource/cormorant-sc/latin-500.css';
import '@fontsource/cormorant-sc/cyrillic-500.css';
import './page.css';
import './analytics.js';
import { softAnchors } from './anchors.js';
import { grainTexture } from './story/textures.js';

grainTexture().catch(() => {});
softAnchors();
