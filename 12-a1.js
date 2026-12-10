/* ===== العمدة store · white/navy app ===== */
const CHUNK = {"always-pads-18plus2.jpg": 1, "amoura-dish-lemon-6l-02.jpg": 1, "amoura-fabric-perfume-lavender-50ml-03.jpg": 1, "amoura-shower-gel-sensitive-250ml-06.jpg": 1, "amoura-washing-powder-01.jpg": 1, "ariel-kees-elbaraka-auto-18.jpg": 1, "ariel-powder-mint-10days-17.jpg": 1, "ariel-power-gel-19.jpg": 1, "bahi-1kg-20off.jpg": 1, "bahi-2kg-saving.jpg": 1, "bahi-automatic-9kg-13.jpg": 2, "bahi-pack-10.jpg": 2, "bahi-pack-15.jpg": 2, "bahi-pack-20.jpg": 2, "bahi-pack-25.jpg": 2, "bahi-pack-30.jpg": 2, "bashrt-plus-soap-paste-05.jpg": 2, "brix-bleach.jpg": 2, "brix-cleaner-blue.jpg": 2, "brix-disinfectant-stain-remover-purple-38.jpg": 2, "brix-multipurpose-disinfectant-1l-36.jpg": 2, "brix-stain-remover-sachet-30.jpg": 3, "brix-stain-remover-twin-32.jpg": 3, "clorox-pouch-23.jpg": 3, "clorox-whitest-whites-bottle-33.jpg": 3, "dorco-eve2-5plus1.jpg": 3, "dosh-soap-4x110g.jpg": 3, "duplex-steel-scourer.jpg": 3, "english-lather-royal-soap-28.jpg": 3, "familia-plus-kitchen-rolls-6-20.jpg": 3, "familia-toilet-3x300.jpg": 3, "feba-liquid-4l-14.jpg": 3, "frida-aqua-peach-320ml-29.jpg": 3, "frida-home-dark-forest-480ml-31.jpg": 3, "frida-shower-gel-1.2l.jpg": 3, "frida-softener-1l.jpg": 3, "glassy-glass-plus-5in1-600ml-34.jpg": 4, "harpic-10x-toilet-cleaner-22.jpg": 4, "hir-hair-remover-strips.jpg": 4, "jo-soap-125g.jpg": 4, "kanyan-cotton-swabs-100-27.jpg": 4, "kitchen-wall-stickers.jpg": 4, "lindo-pro-carton.jpg": 4, "luster-direct-clean-spray.jpg": 4, "melamine-sponge.jpg": 4, "microfiber-mop.jpg": 4, "molid-pads-12plus2-26.jpg": 4, "oxi-2in1-2.5kg.jpg": 4, "oxi-2in1-lavender-sachet.jpg": 4, "oxi-2in1-lord-alsaving-35.jpg": 4, "oxi-2in1-spring-1.5kg.jpg": 4, "oxi-4in1-powder-variants-11.jpg": 5, "papia-kitchen-rolls-5plus1-21.jpg": 5, "pearl-4in1-cartons-sizes-10.jpg": 5, "pearl-4in1-lavender-pack-08.jpg": 5, "pearl-4in1-lavender-pack-09.jpg": 5, "pearl-4in1-lavender-shelf-07.jpg": 5, "pyrosol-flying-insects.jpg": 5, "rant-clean-soap-flakes-120g-15.jpg": 5, "rosy-natural-soap-12.jpg": 5, "sofy-pads-16.jpg": 5, "sondos-multipurpose-paste-lemon-04.jpg": 5, "sparkle-shampoo.jpg": 5, "speed-flash-floor-bath-25.jpg": 6, "speed-flash-floor-bath-37.jpg": 6, "vanish-liquid-3x.jpg": 6, "vanish-multipower.jpg": 6, "vanish-powder-sachet.jpg": 6, "velvetta-softener-1l-24.jpg": 6, "youssef-brite-scrub-4in1-16.jpg": 6};

const chunks = {};
function loadChunk(n) {
  if (!n) return Promise.resolve();
  if (chunks[n]) return chunks[n];
  chunks[n] = new Promise((res) => {
    const s = document.createElement('script');
    s.src = 'imgdata' + n + '.js';
    s.onload = res; s.onerror = res;
    document.head.appendChild(s);
  });
  return chunks[n];
}
function chunkOf(p) { if (!p.image) return 0; if (/^(https?:|\/img\/|data:)/.test(p.image)) return 0; return CHUNK[p.image] || 0; }
function srcOf(p) { if (!p.image) return ''; if (/^(https?:|\/img\/|data:)/.test(p.image)) return p.image; return (window.OMDA_IMG && window.OMDA_IMG[p.image]) || ''; }

let DATA = { shop: {}, categories: [], products: [], brands: [], catImages: {} };
let cart = {}, fav = {}, myOrders = [], tab = 'home', cat = 'الكل', brand = '', term = '', cur = null;

try { cart = JSON.parse(localStorage.getItem('omda_cart') || '{}') || {}; } catch (e) { cart = {}; }
try { fav = JSON.parse(localStorage.getItem('omda_fav') || '{}') || {}; } catch (e) { fav = {}; }
try { myOrders = JSON.parse(localStorage.getItem('omda_my_orders') || '[]') || []; } catch (e) { myOrders = []; }

const $ = (id) => document.getElementById(id);
const esc = (s) => (s == null ? '' : String(s)).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
