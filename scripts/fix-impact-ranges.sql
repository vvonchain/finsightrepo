-- =====================================================
-- FIX: Impact column should contain percentage ranges, not dollar amounts
-- Setting industry-standard percentage ranges for each insight
-- =====================================================

-- Update each insight with correct impact percentage range
UPDATE ai_insights SET impact = '3-8%' WHERE id = 1;   -- Professional Services
UPDATE ai_insights SET impact = '10-15%' WHERE id = 2; -- Enterprise Software & IT
UPDATE ai_insights SET impact = '7-12%' WHERE id = 3;  -- Asset Management
UPDATE ai_insights SET impact = '10-15%' WHERE id = 4; -- Equipment Rental (user specified)
UPDATE ai_insights SET impact = '4-6%' WHERE id = 5;   -- Supplier Volume Deal
UPDATE ai_insights SET impact = '3-5%' WHERE id = 6;   -- R&D Process
UPDATE ai_insights SET impact = '5-7%' WHERE id = 7;   -- Facilities Management
UPDATE ai_insights SET impact = '7-11%' WHERE id = 8;  -- MRO Services
UPDATE ai_insights SET impact = '5-7%' WHERE id = 9;   -- Industrial Gas
UPDATE ai_insights SET impact = '2-3%' WHERE id = 10;  -- Early Payment Discount

-- Verify the fix
SELECT id, LEFT(title, 35) as title, impact
FROM ai_insights
ORDER BY id;
