import { NextResponse } from 'next/server';
import Database from '@/lib/database';
import {
  baanFieldDefinitions,
  coupaFieldDefinitions,
  manufacturingGlossary,
  queryPatterns,
  schemaMetadata
} from '@/lib/data/manufacturing-metadata';

export async function POST() {
  try {
    const client = await Database.getClient();
    let stats = {
      data_dictionary: 0,
      financial_glossary: 0,
      query_patterns: 0,
      schema_metadata: 0
    };

    try {
      // Seed data_dictionary with Baan field definitions
      for (const field of baanFieldDefinitions) {
        await client.query(`
          INSERT INTO data_dictionary 
          (table_name, field_name, display_name, data_type, description, business_rules, example_values, is_required, location, category)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          ON CONFLICT (table_name, field_name) DO UPDATE SET
            display_name = EXCLUDED.display_name,
            description = EXCLUDED.description,
            business_rules = EXCLUDED.business_rules,
            example_values = EXCLUDED.example_values,
            updated_at = NOW()
        `, [
          field.table_name,
          field.field_name,
          field.display_name,
          field.data_type,
          field.description,
          field.business_rules,
          field.example_values,
          field.is_required,
          field.location,
          field.category
        ]);
        stats.data_dictionary++;
      }

      // Seed data_dictionary with Coupa field definitions
      for (const field of coupaFieldDefinitions) {
        await client.query(`
          INSERT INTO data_dictionary 
          (table_name, field_name, display_name, data_type, description, business_rules, example_values, is_required, location, category)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          ON CONFLICT (table_name, field_name) DO UPDATE SET
            display_name = EXCLUDED.display_name,
            description = EXCLUDED.description,
            business_rules = EXCLUDED.business_rules,
            example_values = EXCLUDED.example_values,
            updated_at = NOW()
        `, [
          field.table_name,
          field.field_name,
          field.display_name,
          field.data_type,
          field.description,
          field.business_rules,
          field.example_values,
          field.is_required,
          field.location,
          field.category
        ]);
        stats.data_dictionary++;
      }

      // Seed financial_glossary with manufacturing terms
      for (const term of manufacturingGlossary) {
        await client.query(`
          INSERT INTO financial_glossary 
          (term, abbreviation, definition, category, usage_examples, related_terms, manufacturing_context)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (term) DO UPDATE SET
            definition = EXCLUDED.definition,
            usage_examples = EXCLUDED.usage_examples,
            manufacturing_context = EXCLUDED.manufacturing_context,
            updated_at = NOW()
        `, [
          term.term,
          term.abbreviation,
          term.definition,
          term.category,
          term.usage_examples,
          term.related_terms,
          term.manufacturing_context
        ]);
        stats.financial_glossary++;
      }

      // Seed query_patterns
      for (const pattern of queryPatterns) {
        await client.query(`
          INSERT INTO query_patterns 
          (pattern_name, natural_language_query, intent_category, required_fields, suggested_sql, expected_result_structure, manufacturing_context)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (pattern_name) DO UPDATE SET
            natural_language_query = EXCLUDED.natural_language_query,
            suggested_sql = EXCLUDED.suggested_sql,
            manufacturing_context = EXCLUDED.manufacturing_context,
            updated_at = NOW()
        `, [
          pattern.pattern_name,
          pattern.natural_language_query,
          pattern.intent_category,
          pattern.required_fields,
          pattern.suggested_sql,
          JSON.stringify(pattern.expected_result_structure),
          pattern.manufacturing_context
        ]);
        stats.query_patterns++;
      }

      // Seed schema_metadata
      for (const schema of schemaMetadata) {
        await client.query(`
          INSERT INTO schema_metadata 
          (table_name, display_name, description, primary_key, location, data_source, record_count, relationships)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (table_name) DO UPDATE SET
            display_name = EXCLUDED.display_name,
            description = EXCLUDED.description,
            relationships = EXCLUDED.relationships,
            updated_at = NOW()
        `, [
          schema.table_name,
          schema.display_name,
          schema.description,
          schema.primary_key,
          schema.location,
          schema.data_source,
          schema.record_count,
          JSON.stringify(schema.relationships)
        ]);
        stats.schema_metadata++;
      }

      client.release();

      return NextResponse.json({
        success: true,
        message: 'Manufacturing overhead metadata seeded successfully',
        stats
      });

    } catch (error) {
      client.release();
      throw error;
    }
  } catch (error) {
    console.error('Seed failed:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
