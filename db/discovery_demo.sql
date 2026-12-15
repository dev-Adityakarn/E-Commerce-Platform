-- Synthetic catalog for repeatable discovery judgments.
INSERT INTO market_category(id,name,required_keys) VALUES
 ('14141414-0000-4000-8000-000000000001','Drinkware','{}'),
 ('14141414-0000-4000-8000-000000000002','Table lighting','{}'),
 ('14141414-0000-4000-8000-000000000003','Travel bags','{}');
INSERT INTO product VALUES
 ('tara-flask','Tara steel bottle','An insulated bottle for cold drinks.'),
 ('aangan-light','Aangan desk lamp','An adjustable lamp for reading.'),
 ('safar-pack','Safar daypack','A lightweight backpack for day trips.');
INSERT INTO market_definition(product_id,category_id,attrs)
 SELECT p.id,c.id,'{}' FROM (VALUES ('tara-flask','Drinkware'),('aangan-light','Table lighting'),('safar-pack','Travel bags')) p(id,category)
 JOIN market_category c ON c.name=p.category;
INSERT INTO product_identity VALUES ('tara-flask','Tara','TF-50',1),('aangan-light','Aangan','AL-40',1),('safar-pack','Safar','SP-20',1);
INSERT INTO variant VALUES ('tara-small','tara-flask','Black',500),('tara-large','tara-flask','Red',1000),('aangan-brass','aangan-light','Brass',NULL),('safar-green','safar-pack','Green',NULL);
INSERT INTO offer VALUES
 ('tara-one','tara-small','paper','PP-TARA-S','new',75000,0,2,4),
 ('tara-two','tara-large','bind','BH-TARA-L','new',90000,0,2,4),
 ('aangan-one','aangan-brass','paper','PP-AANGAN','new',120000,0,2,4),
 ('safar-one','safar-green','bind','BH-SAFAR','new',140000,0,2,4);
INSERT INTO stock VALUES ('tara-one','p-del','paper',4),('tara-two','b-pnq','bind',6),('aangan-one','p-del','paper',3),('safar-one','b-pnq','bind',5);
