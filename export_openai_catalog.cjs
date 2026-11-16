const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: './next-app/.env.local' });
require('dotenv').config({ path: './.env' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

function cleanText(str) {
  if (!str) return '';
  return str
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/â€“|–|—/g, '-')
    .replace(/â€œ|â€/g, '"')
    .replace(/â€™/g, "'")
    .replace(/\r?\n|\r/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeCsv(val) {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return '"' + str + '"';
}

async function exportCatalog() {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('institute_id', 10)
    .eq('is_active', true)
    .order('id', { ascending: true });

  if (error) {
    console.error('Error fetching products:', error);
    return;
  }

  const headers = [
    'id',
    'title',
    'description',
    'link',
    'image_link',
    'price',
    'availability',
    'brand',
    'condition',
    'product_type'
  ];

  const rows = [headers.join(',')];

  for (const p of data) {
    const link = `https://maheshiesacademy.edustacks.co.in/store/product/${p.id}`;
    const imgLink = p.image || 'https://pub-7ebc64389e3648b195eaa7d615ca4216.r2.dev/product-images/1792906059170_2dcq179d6bc.jpg';
    const priceStr = `${parseFloat(p.price || 0).toFixed(2)} INR`;
    const desc = cleanText(p.short_description || p.meta_description || p.description || p.title);

    const row = [
      escapeCsv(p.id),
      escapeCsv(p.title),
      escapeCsv(desc),
      escapeCsv(link),
      escapeCsv(imgLink),
      escapeCsv(priceStr),
      escapeCsv('in_stock'),
      escapeCsv('Mahesh IES Academy'),
      escapeCsv('new'),
      escapeCsv('Online Courses & Test Series')
    ];
    rows.push(row.join(','));
  }

  const csvContent = rows.join('\n');
  const targetPath = path.resolve('d:/dev/LMS APP/mahesh_ies_academy_products.csv');
  const downloadsPath = path.resolve('C:/Users/mahes/Downloads/mahesh_ies_academy_products.csv');
  const brainPath = path.resolve('C:/Users/mahes/.gemini/antigravity/brain/389dca10-7c70-46fe-81ca-f21262ff9088/mahesh_ies_academy_products.csv');

  fs.writeFileSync(targetPath, csvContent, 'utf-8');
  try {
    fs.writeFileSync(downloadsPath, csvContent, 'utf-8');
  } catch (err) {
    console.warn(`Could not overwrite ${downloadsPath} directly (file may be open in Excel):`, err.message);
    const altPath = path.resolve('C:/Users/mahes/Downloads/mahesh_ies_academy_catalog.csv');
    fs.writeFileSync(altPath, csvContent, 'utf-8');
    console.log(`Saved copy to: ${altPath}`);
  }
  fs.writeFileSync(brainPath, csvContent, 'utf-8');

  console.log(`Successfully exported ${data.length} active products to CSV:`);
  console.log(`1. ${targetPath}`);
  console.log(`2. ${downloadsPath}`);
  console.log(`3. ${brainPath}`);
}

exportCatalog();
