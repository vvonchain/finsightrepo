import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function importDirectSpend() {
  const client = await pool.connect();
  
  try {
    const csvPath = path.join(process.cwd(), 'attached_assets/order_line_list_for_excel_1765908274907.csv');
    const csvContent = fs.readFileSync(csvPath, 'utf-8');
    const lines = csvContent.split('\n').filter(line => line.trim());
    
    const header = lines[0];
    const dataLines = lines.slice(1);
    
    console.log(`Found ${dataLines.length} records to import`);
    
    let imported = 0;
    let skipped = 0;
    
    for (const line of dataLines) {
      if (!line.trim()) continue;
      
      const parts = parseCSVLine(line);
      if (parts.length < 12) {
        skipped++;
        continue;
      }
      
      const [poNumber, orderDateStr, requestedBy, account, supplier, orderStatus, orderTransmissionStatus, qtyStr, item, priceStr, lineTotalStr, uom] = parts;
      
      const orderDate = parseDate(orderDateStr);
      const qty = qtyStr ? parseFloat(qtyStr.replace(/,/g, '')) : null;
      const price = parseFloat(priceStr.replace(/,/g, '')) || 0;
      const lineTotal = parseFloat(lineTotalStr.replace(/,/g, '')) || 0;
      
      try {
        await client.query(`
          INSERT INTO coupa_directspend (po_number, order_date, requested_by, account, supplier, order_status, order_transmission_status, qty, item, price, line_total, uom)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `, [poNumber, orderDate, requestedBy, account, supplier, orderStatus, orderTransmissionStatus, qty, item, price, lineTotal, uom || null]);
        imported++;
      } catch (err) {
        console.error(`Error importing row: ${err}`);
        skipped++;
      }
    }
    
    console.log(`Import complete: ${imported} imported, ${skipped} skipped`);
    
    const countResult = await client.query('SELECT COUNT(*) as count FROM coupa_directspend');
    console.log(`Total records in table: ${countResult.rows[0].count}`);
    
  } finally {
    client.release();
    await pool.end();
  }
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  
  return result;
}

function parseDate(dateStr: string): Date {
  const [month, day, year] = dateStr.split('/');
  const fullYear = parseInt(year) < 50 ? 2000 + parseInt(year) : 1900 + parseInt(year);
  return new Date(fullYear, parseInt(month) - 1, parseInt(day));
}

importDirectSpend().catch(console.error);
