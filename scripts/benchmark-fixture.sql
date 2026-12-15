-- Seed once on a dedicated local disposable database, in one transaction.
INSERT INTO seller SELECT 'bench-s'||i,'Benchmark store '||i,'third_party' FROM generate_series(1,5)i;
INSERT INTO warehouse SELECT 'bench-w'||i,'bench-s'||i FROM generate_series(1,5)i;
INSERT INTO product
 SELECT 'bench-p'||i,(ARRAY['Bottle','Lamp','Notebook','Daypack'])[1+i%4]||' Series '||i,
 'Synthetic assortment family '||lpad((i%100)::text,3,'0') FROM generate_series(1,10000)i;
INSERT INTO market_definition(product_id,category_id,attrs)
 SELECT 'bench-p'||i, (ARRAY['14141414-0000-4000-8000-000000000001','14141414-0000-4000-8000-000000000002','14141414-0000-4000-8000-000000000001','14141414-0000-4000-8000-000000000003'])[1+i%4]::uuid,'{}'
 FROM generate_series(1,10000)i;
INSERT INTO product_identity SELECT 'bench-p'||i,'Study','BMODEL-'||i,1 FROM generate_series(1,10000)i;
INSERT INTO variant SELECT 'bench-v'||i||'-'||j,'bench-p'||i,CASE j WHEN 1 THEN 'Black' ELSE 'Red' END,
 CASE WHEN i%4=0 THEN 500*j END FROM generate_series(1,10000)i CROSS JOIN generate_series(1,2)j;
INSERT INTO offer SELECT 'bench-o'||i||'-'||j||'-'||k,'bench-v'||i||'-'||j,'bench-s'||k,'PRIV-'||i||'-'||j,'new',20000+100*(i%800)+100*j+13*k,350*k,2,5
 FROM generate_series(1,10000)i CROSS JOIN generate_series(1,2)j CROSS JOIN generate_series(1,5)k;
INSERT INTO stock SELECT o.id,'bench-w'||right(o.seller_id,1),o.seller_id,abs(hashtext(o.id)::bigint)%8
 FROM offer o WHERE o.id LIKE 'bench-o%';
