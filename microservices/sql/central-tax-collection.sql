-- Explicit collection policy. Existing quotes/orders keep HOTEL and their agreed amounts.
DO $$
DECLARE tbl regclass; item record; table_name text;
BEGIN
 FOREACH table_name IN ARRAY ARRAY['quotes','orders'] LOOP
  tbl:=to_regclass(table_name);
  IF tbl IS NULL THEN CONTINUE; END IF;
  EXECUTE format('ALTER TABLE %s ADD COLUMN IF NOT EXISTS tax_collection varchar(10) NOT NULL DEFAULT ''HOTEL'' CHECK(tax_collection IN (''HOTEL'',''BOOKING''))',tbl);
  FOR item IN SELECT conname FROM pg_constraint WHERE conrelid=tbl AND contype='c' AND (pg_get_constraintdef(oid) ~ '(vat_value|vat_percent|municipal_fee)' OR conname=table_name||'_tax_policy') LOOP
   EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',tbl,item.conname);
  END LOOP;
  IF table_name='quotes' THEN
   EXECUTE format('ALTER TABLE %s ADD CONSTRAINT quotes_tax_policy CHECK ((tax_collection=''HOTEL'' AND vat_value=round(subtotal*0.15,2) AND municipal_fee=2.00*(end_date-start_date)*quantity) OR (tax_collection=''BOOKING'' AND vat_value=0 AND municipal_fee=0))',tbl);
  ELSE
   EXECUTE format('ALTER TABLE %s ADD CONSTRAINT orders_tax_policy CHECK ((tax_collection=''HOTEL'' AND vat_percent=15 AND vat_value=round(subtotal*vat_percent/100,2) AND municipal_fee=2.00*(end_date-start_date)*quantity) OR (tax_collection=''BOOKING'' AND vat_percent=0 AND vat_value=0 AND municipal_fee=0))',tbl);
  END IF;
  EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I CHECK(total=subtotal+vat_value+municipal_fee-discount)',tbl,table_name||'_collected_total');
 END LOOP;
END $$;
