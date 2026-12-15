INSERT INTO product VALUES ('field-notes','Fieldwork Notebook','An everyday A5 notebook with a clothbound cover, lay-flat binding and 192 pages of warm ivory dot-grid paper.');
INSERT INTO variant VALUES ('moss','field-notes','Moss'),('clay','field-notes','Clay');
INSERT INTO seller VALUES ('folio','Folio Supply','first_party'),('paper','Paper & Pencil Trading Company','third_party'),('bind','Bindery House','third_party');
INSERT INTO offer VALUES
 ('fm','moss','folio','FW-M','new',84900,0,2,3),('pm','moss','paper','A5-M','new',79950,3900,4,6),('bm','moss','bind','GRID-G','like_new',69900,4900,3,4),
 ('fc','clay','folio','FW-C','new',84900,0,2,3),('pc','clay','paper','A5-C','new',81900,3900,4,6);
INSERT INTO warehouse VALUES ('f-blr','folio'),('p-del','paper'),('b-pnq','bind');
INSERT INTO stock VALUES ('fm','f-blr','folio',12),('pm','p-del','paper',4),('bm','b-pnq','bind',0),('fc','f-blr','folio',5),('pc','p-del','paper',2);
