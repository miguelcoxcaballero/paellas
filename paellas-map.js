(function (global) {
  "use strict";

  var MAP_DATA = {"w":1270,"h":500,"fireBand":[214.0,78.8,842.0,82.7],"nearBand":[55.0,169.2,1030.0,136.6],"southBand":[55.0,313.5,1030.0,159.6],"labels":{"zoneFireHeading":[620.0,62.5],"zoneNearChip":[62.0,175.0],"zoneSouthChip":[650.0,453.8],"escenario":[505.0,370.2],"barra":[75.0,144.2],"control":[78.0,62.5],"agua":[160.0,115.4],"wcTop":[367.0,21.2],"wcRight":[992.0,169.2],"salidaEmerg":[1172.0,101.0],"salida1":[335.0,421.2],"salida2":[730.0,488.5]},"paths":"M38.3,-113.8L38.3,-195.6M38.3,-113.8L38.3,54.1M728.7,487.4L882.2,165.6L37.1,165.7L34.9,363.6ZM759.2,492.7L1539.1,629.0L1538.5,165.2L915.3,165.6ZM592.3,759.4L705.6,521.9L34.5,404.5L32.2,613.6L307.8,688.5ZM1539.1,956.8L1538.7,668.0L736.1,527.3L621.9,766.6L978.6,848.1L1136.6,880.6L1372.9,927.1ZM68.0,119.5L114.3,119.4L114.4,155.3L1538.0,153.7M116.3,117.5L116.4,153.4L1538.0,151.7M31.6,667.2L30.0,833.4M68.3,83.0L1488.5,83.0M57.5,81.1L1488.5,81.1M693.0,840.2L664.8,833.8L463.7,785.0L292.7,741.6L116.1,693.8L31.6,667.2M1252.3,-205.6L1252.3,-167.0L1382.3,-167.0L1382.2,-1436.2L1335.8,-1436.2L532.2,-1570.7L532.2,-1609.3L402.2,-1609.3L402.3,-340.1L448.7,-340.1ZM68.3,83.0L38.3,54.1M95.5,-229.7L84.3,-229.7L69.7,-216.7L70.0,-77.9L70.3,46.8L311.8,46.0M45.6,-214.4L46.3,73.7M-149.7,-275.8L-149.0,44.4M-81.2,44.3L-20.5,44.1M-149.0,44.4L-224.3,44.6M-148.0,490.1L-147.3,810.3M-148.0,490.1L-223.4,490.3M-80.2,489.9L-19.5,489.8M-81.9,-275.9L-81.2,44.3M-21.2,-276.1L-20.5,44.1M-19.5,489.8L-18.8,810.0M-48.9,371.2L-48.8,388.6L-66.9,388.6L-66.9,371.2L-48.9,371.2M-172.0,371.3L-171.9,388.8L-190.0,388.8L-190.1,371.3L-172.0,371.3M-171.8,135.1L-171.7,152.4L-189.8,152.4L-189.9,135.1L-171.8,135.1M-48.7,134.8L-48.6,152.1L-66.7,152.2L-66.8,134.9L-48.7,134.8M-80.2,489.9L-79.5,810.1M68.0,117.6L37.0,145.5M37.1,165.7L37.0,145.5M68.0,117.6L116.3,117.5M182.4,150.6L182.3,127.5L168.3,127.5L168.4,150.6L182.4,150.6M1403.7,396.4L1404.8,396.1L1405.9,394.6L1406.2,393.4L1405.9,392.3L1405.4,391.7L1404.9,390.5L1404.5,389.2L1404.7,388.0L1405.0,387.0L1405.6,386.0L1406.3,385.3L1407.8,384.5L1408.9,383.7L1409.6,382.2L1410.4,379.9L1410.7,377.2L1409.7,375.2L1408.5,374.2L1406.3,372.7L1403.2,371.1L1401.3,369.6L1400.1,368.1L1398.1,366.2L1396.6,365.2L1394.7,364.5L1392.3,364.3L1390.5,364.6L1389.0,365.4L1387.4,366.5L1385.2,366.9L1382.9,367.0L1379.5,366.7L1376.5,366.2L1374.7,365.7L1372.2,364.8L1368.8,363.5L1366.6,362.4L1364.3,361.9L1361.9,361.9L1360.2,362.4L1358.0,364.0L1356.7,366.7L1355.5,371.3L1355.5,375.5L1356.5,378.3L1358.8,382.3L1361.6,384.4L1363.9,385.6L1366.1,386.0L1368.1,386.2L1369.7,386.4L1371.4,387.5L1372.9,389.1L1374.1,391.1L1375.7,392.3L1377.8,393.7L1379.5,394.2L1381.1,394.1L1382.5,393.5L1384.1,393.4L1385.3,393.7L1386.4,394.9L1387.6,396.1L1389.3,397.3L1391.2,398.1L1392.9,398.5L1395.1,398.8L1397.3,398.5L1398.0,398.1L1398.4,397.2L1399.5,395.4L1400.5,395.0L1401.2,395.1L1401.5,396.0L1402.5,396.4L1403.1,396.6ZM1296.3,359.6L1295.5,359.9L1294.8,361.0L1294.6,361.9L1294.9,362.7L1295.2,363.1L1295.6,363.9L1296.0,364.8L1295.9,365.8L1295.7,366.3L1295.3,367.2L1294.8,367.7L1293.8,368.3L1293.0,368.8L1292.6,370.0L1292.1,371.6L1292.0,373.7L1292.8,375.0L1293.7,375.7L1295.3,376.6L1297.5,377.7L1298.9,378.7L1299.8,379.7L1301.4,381.1L1302.5,381.6L1303.8,382.1L1305.5,382.2L1306.8,381.8L1307.9,381.3L1309.0,380.4L1310.5,380.1L1312.2,379.9L1314.6,380.0L1316.8,380.4L1318.1,380.6L1319.9,381.2L1322.4,382.0L1324.0,382.7L1325.7,383.0L1327.3,382.9L1328.5,382.4L1330.0,381.3L1330.9,379.2L1331.6,376.0L1331.4,373.0L1330.6,371.1L1328.8,368.2L1326.8,366.8L1325.1,366.1L1323.5,365.9L1322.1,365.8L1320.9,365.6L1319.7,365.0L1318.5,363.8L1317.6,362.5L1316.4,361.6L1314.9,360.8L1313.6,360.4L1312.5,360.6L1311.5,361.1L1310.4,361.2L1309.5,361.0L1308.7,360.2L1307.8,359.4L1306.6,358.6L1305.1,358.1L1304.0,357.8L1302.4,357.6L1300.7,358.0L1300.3,358.3L1300.0,358.8L1299.3,360.2L1298.6,360.6L1298.1,360.5L1297.9,359.9L1297.1,359.6L1296.7,359.5ZM-48.9,294.4L-48.8,336.5L-102.6,336.6L-102.6,294.4L-48.9,294.4M-26.1,229.0L-26.0,255.5L-59.8,255.6L-59.8,229.0L-26.1,229.0M-20.3,120.4L-19.7,404.2L-225.6,404.2L-225.6,120.4L-20.3,120.4M1410.6,128.9L1410.6,150.1L1155.5,150.7L1155.5,129.5ZM388.3,249.5L590.0,334.0L578.3,360.6L376.6,276.1L388.3,249.5M614.7,299.1L618.5,296.1M764.5,327.1L766.6,331.5M178.5,168.8L193.7,208.4L143.3,226.2L128.1,186.7L178.5,168.8M67.9,119.5L39.0,145.5","buildings":"M392.4,-92.6L337.4,-92.6M392.2,32.5L337.3,32.2M392.2,32.5L392.4,-92.6M337.3,32.2L337.4,-92.6","vallas":"M1447.9,18.7L1392.3,18.7M1448.0,-28.4L1392.4,-28.4M1121.3,49.0L1121.3,82.7M949.2,523.8L34.9,363.6L37.0,145.5M1148.7,95.5L1121.3,114.2M978.9,452.9L977.8,454.6M89.2,368.2L87.8,375.3M122.6,93.7L122.6,69.6M147.6,69.6L122.6,69.6M1121.3,114.2L1120.5,116.2L1120.5,152.2L1094.3,178.7L1081.2,209.8L1068.0,241.1L1054.9,272.2L1041.8,303.5L1028.7,334.6L1015.6,365.9L1002.5,397.0L989.4,428.3L963.1,490.7L963.1,490.7L963.1,490.7L949.6,523.8M744.1,514.5L729.7,485.3M329.5,442.1L353.5,419.4M366.1,83.1L366.4,48.0M516.1,84.1L516.4,49.0M666.1,85.3L666.4,50.1M816.1,86.3L816.4,51.3M966.1,87.4L966.4,52.3M1152.7,503.3L1117.7,503.5M1307.1,535.3L1292.6,506.1M198.5,143.3L198.5,150.5L203.5,150.5L203.5,143.3ZM199.0,143.7L199.0,150.0L202.6,150.0L202.6,143.7ZM202.6,146.8L201.4,146.8L201.4,146.8L202.6,146.8M198.5,118.1L198.5,125.3L203.5,125.3L203.5,118.1ZM199.0,118.6L199.0,124.8L202.6,124.8L202.6,118.6ZM202.6,121.6L201.5,121.6L201.5,121.7L202.6,121.7M198.5,125.8L198.5,142.9L203.5,142.9L203.5,125.8ZM199.0,126.2L199.0,142.4L202.6,142.4L202.6,126.2ZM202.6,129.4L201.5,129.4L201.5,129.4L202.6,129.4M202.6,133.9L201.5,133.9L201.5,133.9L202.6,133.9M202.6,138.8L201.5,138.8L201.5,138.8L202.6,138.8M122.6,117.7L122.6,93.7M76.6,130.7L97.6,117.7M97.6,117.7L122.6,117.7M37.0,145.5L48.6,124.1M48.6,124.1L72.6,117.7M509.4,381.2L509.4,379.7M539.4,381.4L509.4,381.2M539.4,384.3L539.4,381.4M559.4,380.9L539.4,384.3M539.5,377.1L559.4,380.9M539.4,380.0L539.5,377.1M509.4,379.7L539.4,380.0","services":"M59.2,164.1L59.2,159.8L41.2,159.8L41.2,164.1ZM95.2,164.1L95.2,159.8L77.2,159.8L77.2,164.1ZM113.2,164.1L113.2,159.8L95.2,159.8L95.2,164.1ZM108.7,159.8L113.2,159.8L113.2,142.5L108.7,142.5ZM448.1,369.4L456.1,351.8L465.3,355.7L457.3,373.3L448.1,369.4M456.1,351.8L464.1,334.2L473.3,338.1L465.3,355.7L456.1,351.8M457.3,373.3L465.3,355.7L474.4,359.5L466.4,377.1L457.3,373.3M465.3,355.7L473.3,338.1L482.4,341.9L474.4,359.5L465.3,355.7M466.4,377.1L474.4,359.5L483.6,363.4L475.6,381.0L466.4,377.1M474.4,359.5L482.4,341.9L491.6,345.8L483.6,363.4L474.4,359.5M475.6,381.0L483.6,363.4L492.8,367.2L484.8,384.8L475.6,381.0M483.6,363.4L491.6,345.8L500.8,349.6L492.8,367.2L483.6,363.4M484.8,384.8L492.8,367.2L501.9,371.1L493.9,388.7L484.8,384.8M492.8,367.2L500.8,349.6L509.9,353.5L501.9,371.1L492.8,367.2M440.1,387.1L448.1,369.4L457.3,373.3L449.3,391.0L440.1,387.1M449.3,391.0L457.3,373.3L466.4,377.1L458.4,394.8L449.3,391.0M458.4,394.8L466.4,377.1L475.6,381.0L467.6,398.6L458.4,394.8M467.6,398.6L475.6,381.0L484.8,384.8L476.8,402.4L467.6,398.6M476.8,402.4L484.8,384.8L493.9,388.7L485.9,406.2L476.8,402.4M108.7,142.5L113.2,142.5L113.2,125.2L108.7,125.2ZM77.2,164.1L77.2,159.8L59.2,159.8L59.2,164.1ZM1052.6,196.7L1059.0,200.6L1068.5,185.9L1062.1,182.0ZM1042.9,211.7L1049.2,215.5L1058.8,200.8L1052.4,197.0ZM1025.1,231.9L1019.0,227.7L1008.6,241.8L1014.7,246.1ZM1035.8,217.6L1029.6,213.4L1019.2,227.5L1025.3,231.6ZM1044.1,247.2L1037.7,243.6L1028.5,258.4L1034.9,262.1ZM1053.5,232.0L1047.0,228.4L1037.8,243.3L1044.3,246.9ZM984.3,243.7L979.4,249.0L993.0,260.4L997.9,255.0ZM970.5,232.0L965.6,237.5L979.1,248.8L984.1,243.4Z","fireGrid":"M216.1,83.0L216.1,153.3M246.1,83.0L246.1,153.3M276.1,83.0L276.1,153.3M306.1,83.0L306.1,153.3M336.1,83.0L336.1,153.3M366.1,83.1L366.1,153.4M396.1,83.1L396.1,153.4M426.1,82.9L426.1,153.2M456.2,82.9L456.2,153.2M486.2,82.8L486.2,153.1M516.2,82.8L516.2,153.1M546.2,82.7L546.2,153.0M576.3,82.7L576.3,153.0M606.3,82.7L606.3,153.0M636.3,82.7L636.3,153.0M666.3,82.6L666.3,152.9M696.3,82.6L696.3,152.9M726.3,82.5L726.3,152.8M756.4,82.5L756.4,152.8M786.4,82.5L786.4,152.7M816.4,82.5L816.4,152.7M846.4,82.4L846.4,152.7M876.5,82.4L876.5,152.7M906.5,82.4L906.5,152.7M936.5,82.4L936.5,152.7M966.5,82.4L966.5,152.7M996.5,82.4L996.5,152.7M1026.5,82.4L1026.5,152.7M1056.5,82.4L1056.5,152.7","stage":"","trees":[[1100.8,395.6,20.0],[1114.8,312.2,20.0],[1036.7,349.1,20.0],[1204.4,316.9,20.0],[1190.4,400.4,20.0],[72.3,363.8,10.1],[63.3,418.6,10.1],[106.1,370.2,10.1],[97.0,424.9,10.1],[136.0,376.1,10.1],[126.9,430.8,10.1],[168.9,380.9,10.1],[159.9,435.6,10.1],[198.4,386.3,10.1],[189.4,441.2,10.1],[224.5,392.3,10.1],[215.5,447.0,10.1],[259.0,397.7,10.1],[250.0,452.4,10.1],[288.9,403.6,10.1],[279.9,458.3,10.1],[321.9,408.4,10.1],[312.8,463.1,10.1],[351.4,413.8,10.1],[342.3,468.7,10.1],[377.4,419.7,10.1],[368.4,474.5,10.1],[410.9,425.6,10.1],[401.9,480.4,10.1],[440.8,431.4,10.1],[431.8,486.2,10.1],[473.8,436.3,10.1],[464.7,491.1,10.1],[503.3,441.8,10.1],[494.3,496.5,10.1],[529.4,447.7,10.1],[520.3,502.4,10.1],[564.5,452.3,10.1],[555.5,507.0,10.1],[594.4,458.2,10.1],[585.4,512.9,10.1],[627.4,463.0,10.1],[618.3,517.7,10.1],[656.9,468.5,10.1],[682.9,474.3,10.1],[705.3,478.2,10.1],[726.2,481.6,10.1],[772.2,486.4,10.1],[799.6,490.4,10.1],[825.6,495.2,10.1],[853.0,499.1,10.1]],"wcs":[[354.3,37.7],[364.6,37.7],[374.8,37.7],[385.1,37.7],[972.2,445.7],[976.7,436.0],[981.2,426.3],[985.6,416.6],[1136.3,478.2],[1071.6,159.8],[1081.9,159.8],[1092.1,159.8],[1102.4,159.7]],"lena":[[292.5,161.6],[418.3,160.6],[593.1,160.6],[717.5,160.7],[859.1,161.0],[1035.1,159.3]],"fuegos":[{"id":"F01","num":1,"row":"N","cx":10.07,"cy":246.62,"x":230.7,"y":90.2},{"id":"F02","num":2,"row":"S","cx":10.07,"cy":242.67,"x":230.7,"y":128.2},{"id":"F03","num":3,"row":"N","cx":13.19,"cy":244.81,"x":261.9,"y":107.6},{"id":"F04","num":4,"row":"S","cx":13.2,"cy":240.64,"x":262.0,"y":147.7},{"id":"F05","num":5,"row":"N","cx":16.32,"cy":246.61,"x":293.2,"y":90.3},{"id":"F06","num":6,"row":"S","cx":16.32,"cy":242.65,"x":293.2,"y":128.4},{"id":"F07","num":7,"row":"N","cx":19.25,"cy":244.84,"x":322.5,"y":107.3},{"id":"F08","num":8,"row":"S","cx":19.26,"cy":240.67,"x":322.6,"y":147.4},{"id":"F09","num":9,"row":"N","cx":22.32,"cy":246.6,"x":353.2,"y":90.4},{"id":"F10","num":10,"row":"S","cx":22.32,"cy":242.65,"x":353.2,"y":128.4},{"id":"F11","num":11,"row":"N","cx":25.25,"cy":244.83,"x":382.5,"y":107.4},{"id":"F12","num":12,"row":"S","cx":25.27,"cy":240.67,"x":382.7,"y":147.4},{"id":"F13","num":13,"row":"N","cx":28.33,"cy":246.62,"x":413.3,"y":90.2},{"id":"F14","num":14,"row":"S","cx":28.33,"cy":242.67,"x":413.3,"y":128.2},{"id":"F15","num":15,"row":"N","cx":31.26,"cy":244.86,"x":442.6,"y":107.1},{"id":"F16","num":16,"row":"S","cx":31.27,"cy":240.69,"x":442.7,"y":147.2},{"id":"F17","num":17,"row":"N","cx":34.33,"cy":246.63,"x":473.3,"y":90.1},{"id":"F18","num":18,"row":"S","cx":34.33,"cy":242.68,"x":473.3,"y":128.1},{"id":"F19","num":19,"row":"N","cx":37.26,"cy":244.86,"x":502.6,"y":107.1},{"id":"F20","num":20,"row":"S","cx":37.28,"cy":240.69,"x":502.8,"y":147.2},{"id":"F21","num":21,"row":"N","cx":40.33,"cy":246.63,"x":533.3,"y":90.1},{"id":"F22","num":22,"row":"S","cx":40.34,"cy":242.68,"x":533.4,"y":128.1},{"id":"F23","num":23,"row":"N","cx":43.26,"cy":244.87,"x":562.6,"y":107.0},{"id":"F24","num":24,"row":"S","cx":43.28,"cy":240.7,"x":562.8,"y":147.1},{"id":"F25","num":25,"row":"N","cx":46.34,"cy":246.64,"x":593.4,"y":90.0},{"id":"F26","num":26,"row":"S","cx":46.34,"cy":242.69,"x":593.4,"y":128.0},{"id":"F27","num":27,"row":"N","cx":49.27,"cy":244.88,"x":622.7,"y":106.9},{"id":"F28","num":28,"row":"S","cx":49.28,"cy":240.71,"x":622.8,"y":147.0},{"id":"F29","num":29,"row":"N","cx":52.34,"cy":246.65,"x":653.4,"y":89.9},{"id":"F30","num":30,"row":"S","cx":52.34,"cy":242.7,"x":653.4,"y":127.9},{"id":"F31","num":31,"row":"N","cx":55.27,"cy":244.89,"x":682.7,"y":106.8},{"id":"F32","num":32,"row":"S","cx":55.29,"cy":240.72,"x":682.9,"y":146.9},{"id":"F33","num":33,"row":"N","cx":58.35,"cy":246.66,"x":713.5,"y":89.8},{"id":"F34","num":34,"row":"S","cx":58.35,"cy":242.71,"x":713.5,"y":127.8},{"id":"F35","num":35,"row":"N","cx":61.28,"cy":244.89,"x":742.8,"y":106.8},{"id":"F36","num":36,"row":"S","cx":61.29,"cy":240.72,"x":742.9,"y":146.9},{"id":"F37","num":37,"row":"N","cx":64.35,"cy":246.66,"x":773.5,"y":89.8},{"id":"F38","num":38,"row":"S","cx":64.35,"cy":242.71,"x":773.5,"y":127.8},{"id":"F39","num":39,"row":"N","cx":67.28,"cy":244.9,"x":802.8,"y":106.7},{"id":"F40","num":40,"row":"S","cx":67.3,"cy":240.73,"x":803.0,"y":146.8},{"id":"F41","num":41,"row":"N","cx":70.35,"cy":246.67,"x":833.5,"y":89.7},{"id":"F42","num":42,"row":"S","cx":70.36,"cy":242.72,"x":833.6,"y":127.7},{"id":"F43","num":43,"row":"N","cx":73.28,"cy":244.91,"x":862.8,"y":106.6},{"id":"F44","num":44,"row":"S","cx":73.3,"cy":240.74,"x":863.0,"y":146.7},{"id":"F45","num":45,"row":"N","cx":76.36,"cy":246.67,"x":893.6,"y":89.7},{"id":"F46","num":46,"row":"S","cx":76.36,"cy":242.72,"x":893.6,"y":127.7},{"id":"F47","num":47,"row":"N","cx":79.29,"cy":244.91,"x":922.9,"y":106.6},{"id":"F48","num":48,"row":"S","cx":79.3,"cy":240.74,"x":923.0,"y":146.7},{"id":"F49","num":49,"row":"N","cx":82.36,"cy":246.67,"x":953.6,"y":89.7},{"id":"F50","num":50,"row":"S","cx":82.36,"cy":242.72,"x":953.6,"y":127.7},{"id":"F51","num":51,"row":"N","cx":85.29,"cy":244.97,"x":982.9,"y":106.1},{"id":"F52","num":52,"row":"S","cx":85.3,"cy":240.74,"x":983.0,"y":146.7},{"id":"F53","num":53,"row":"N","cx":88.36,"cy":246.67,"x":1013.6,"y":89.7},{"id":"F54","num":54,"row":"S","cx":88.37,"cy":242.72,"x":1013.7,"y":127.7},{"id":"F55","num":55,"row":"S","cx":91.22,"cy":240.87,"x":1042.2,"y":145.5},{"id":"F56","num":56,"row":"N","cx":91.29,"cy":244.97,"x":1042.9,"y":106.1}],"slots":[{"id":"M01","num":1,"cx":25.79,"cy":237.16,"x":387.9,"y":181.2,"dFire":3.55,"near":true,"tc":2,"polys":["M388.1,177.6L388.1,184.8L406.1,184.8L406.1,177.6Z","M369.7,177.6L369.7,184.8L387.7,184.8L387.7,177.6Z"]},{"id":"M02","num":2,"cx":60.48,"cy":236.97,"x":734.8,"y":183.0,"dFire":3.84,"near":true,"tc":2,"polys":["M735.0,179.4L735.0,186.6L753.0,186.6L753.0,179.4Z","M716.6,179.4L716.6,186.6L734.6,186.6L734.6,179.4Z"]},{"id":"M03","num":3,"cx":20.4,"cy":236.28,"x":334.0,"y":189.6,"dFire":4.54,"near":true,"tc":2,"polys":["M334.1,186.0L334.2,193.2L352.2,193.1L352.1,185.9Z","M315.8,186.2L315.9,193.4L333.9,193.2L333.8,186.0Z"]},{"id":"M04","num":4,"cx":46.55,"cy":237.0,"x":595.5,"y":182.7,"dFire":4.61,"near":true,"tc":2,"polys":["M595.6,179.1L595.6,186.3L613.6,186.3L613.6,179.1Z","M577.3,179.1L577.3,186.3L595.3,186.3L595.3,179.1Z"]},{"id":"M05","num":5,"cx":83.97,"cy":236.06,"x":969.7,"y":191.7,"dFire":4.87,"near":true,"tc":2,"polys":["M969.9,188.1L969.9,195.3L987.9,195.3L987.9,188.1Z","M951.6,188.1L951.6,195.3L969.6,195.3L969.6,188.1Z"]},{"id":"M06","num":6,"cx":49.9,"cy":234.9,"x":629.0,"y":202.9,"dFire":5.84,"near":true,"tc":2,"polys":["M629.2,199.3L629.2,206.5L647.2,206.5L647.2,199.3Z","M610.8,199.3L610.8,206.5L628.8,206.5L628.8,199.3Z"]},{"id":"M07","num":7,"cx":9.36,"cy":236.22,"x":223.6,"y":190.2,"dFire":5.86,"near":true,"tc":2,"polys":["M223.6,186.6L223.7,193.8L241.7,193.8L241.6,186.5Z","M205.4,186.7L205.4,193.9L223.4,193.8L223.4,186.6Z"]},{"id":"M08","num":8,"cx":64.7,"cy":234.9,"x":777.0,"y":202.9,"dFire":6.38,"near":true,"tc":2,"polys":["M777.2,199.3L777.2,206.5L795.2,206.5L795.2,199.3Z","M758.8,199.3L758.9,206.5L776.9,206.5L776.8,199.3Z"]},{"id":"M09","num":9,"cx":69.92,"cy":234.91,"x":829.2,"y":202.8,"dFire":6.38,"near":true,"tc":2,"polys":["M829.3,199.2L829.4,206.4L847.4,206.4L847.3,199.2Z","M811.0,199.2L811.0,206.4L829.0,206.4L829.0,199.2Z"]},{"id":"M10","num":10,"cx":40.67,"cy":234.85,"x":536.7,"y":203.4,"dFire":6.41,"near":true,"tc":1,"polys":["M527.7,199.8L527.7,207.0L545.7,206.9L545.7,199.7Z"]},{"id":"M11","num":11,"cx":34.31,"cy":234.84,"x":473.1,"y":203.5,"dFire":6.56,"near":true,"tc":1,"polys":["M464.1,199.8L464.1,207.0L482.1,207.0L482.1,199.8Z"]},{"id":"M12","num":12,"cx":19.89,"cy":233.53,"x":328.9,"y":216.1,"dFire":7.17,"near":true,"tc":2,"polys":["M329.1,212.4L329.1,219.6L347.1,219.6L347.1,212.4Z","M310.8,212.4L310.8,219.6L328.8,219.6L328.8,212.4Z"]},{"id":"M13","num":13,"cx":83.73,"cy":233.74,"x":967.3,"y":214.0,"dFire":7.17,"near":true,"tc":2,"polys":["M967.5,210.5L967.5,217.7L985.5,217.7L985.5,210.5Z","M949.2,210.5L949.2,217.7L967.2,217.7L967.2,210.5Z"]},{"id":"M14","num":14,"cx":12.45,"cy":233.22,"x":254.5,"y":219.0,"dFire":7.46,"near":true,"tc":1,"polys":["M245.5,215.4L245.5,222.6L263.5,222.6L263.5,215.4Z"]},{"id":"M15","num":15,"cx":41.97,"cy":232.12,"x":549.7,"y":229.6,"dFire":8.68,"near":true,"tc":1,"polys":["M540.7,226.0L540.7,233.2L558.7,233.2L558.7,226.0Z"]},{"id":"M16","num":16,"cx":29.91,"cy":231.99,"x":429.1,"y":230.9,"dFire":8.81,"near":true,"tc":2,"polys":["M429.3,227.3L429.3,234.5L447.3,234.4L447.3,227.2Z","M410.9,227.3L410.9,234.5L428.9,234.4L428.9,227.2Z"]},{"id":"M17","num":17,"cx":54.55,"cy":231.22,"x":675.5,"y":238.3,"dFire":9.53,"near":true,"tc":2,"polys":["M675.6,234.7L675.6,241.9L693.6,241.9L693.6,234.7Z","M657.3,234.7L657.3,241.9L675.3,241.9L675.3,234.7Z"]},{"id":"M18","num":18,"cx":48.2,"cy":231.22,"x":612.0,"y":238.3,"dFire":9.55,"near":true,"tc":2,"polys":["M612.1,234.6L612.1,241.8L630.1,241.8L630.1,234.6Z","M593.8,234.6L593.8,241.8L611.8,241.8L611.8,234.6Z"]},{"id":"M19","num":19,"cx":60.52,"cy":231.1,"x":735.2,"y":239.4,"dFire":9.65,"near":true,"tc":2,"polys":["M735.4,235.8L735.4,243.0L753.4,243.0L753.4,235.8Z","M717.0,235.8L717.1,243.0L735.1,243.0L735.0,235.8Z"]},{"id":"M20","num":20,"cx":35.7,"cy":230.83,"x":487.0,"y":242.0,"dFire":9.99,"near":true,"tc":2,"polys":["M487.1,238.5L487.1,245.7L505.1,245.6L505.1,238.4Z","M468.8,238.5L468.8,245.7L486.8,245.6L486.8,238.4Z"]},{"id":"M21","num":21,"cx":15.7,"cy":230.78,"x":287.0,"y":242.5,"dFire":10.17,"near":true,"tc":2,"polys":["M287.1,238.9L287.1,246.2L305.1,246.2L305.1,238.9Z","M268.8,238.9L268.8,246.2L286.8,246.2L286.8,238.9Z"]},{"id":"M22","num":22,"cx":66.77,"cy":230.51,"x":797.7,"y":245.1,"dFire":10.23,"near":true,"tc":2,"polys":["M797.9,241.5L797.9,248.8L815.9,248.7L815.9,241.4Z","M779.5,241.5L779.5,248.8L797.5,248.7L797.5,241.4Z"]},{"id":"M23","num":23,"cx":21.84,"cy":230.72,"x":348.4,"y":243.1,"dFire":10.28,"near":true,"tc":2,"polys":["M348.5,239.5L348.5,246.7L366.5,246.7L366.5,239.5Z","M330.2,239.5L330.2,246.7L348.2,246.7L348.2,239.5Z"]},{"id":"M24","num":24,"cx":9.39,"cy":230.94,"x":223.9,"y":241.0,"dFire":10.42,"near":true,"tc":1,"polys":["M214.9,237.3L214.9,244.5L232.9,244.5L232.9,237.3Z"]},{"id":"M25","num":25,"cx":83.56,"cy":229.65,"x":965.6,"y":253.4,"dFire":11.23,"near":true,"tc":2,"polys":["M965.8,249.8L965.8,257.0L983.8,257.0L983.8,249.8Z","M947.4,249.8L947.5,257.0L965.5,257.0L965.4,249.8Z"]},{"id":"M26","num":26,"cx":5.48,"cy":232.38,"x":184.8,"y":227.1,"dFire":11.27,"near":true,"tc":1,"polys":["M175.8,223.6L175.8,230.8L193.8,230.8L193.8,223.6Z"]},{"id":"M27","num":27,"cx":43.53,"cy":228.74,"x":565.3,"y":262.1,"dFire":11.96,"near":true,"tc":2,"polys":["M565.5,258.6L565.5,265.8L583.5,265.7L583.5,258.5Z","M547.2,258.6L547.2,265.8L565.2,265.7L565.2,258.5Z"]},{"id":"M28","num":28,"cx":62.11,"cy":228.22,"x":751.1,"y":267.1,"dFire":12.53,"near":true,"tc":2,"polys":["M751.2,263.6L751.2,270.8L769.2,270.8L769.2,263.6Z","M732.8,263.6L732.9,270.8L750.9,270.8L750.8,263.6Z"]},{"id":"M29","num":29,"cx":53.23,"cy":228.29,"x":662.3,"y":266.4,"dFire":12.6,"near":true,"tc":1,"polys":["M653.3,262.8L653.3,270.0L671.3,270.0L671.3,262.8Z"]},{"id":"M30","num":30,"cx":36.03,"cy":227.85,"x":490.3,"y":270.7,"dFire":12.9,"near":true,"tc":2,"polys":["M490.5,267.0L490.5,274.2L508.5,274.2L508.5,267.0Z","M472.1,267.0L472.1,274.2L490.1,274.2L490.1,267.0Z"]},{"id":"M31","num":31,"cx":10.13,"cy":227.97,"x":231.3,"y":269.5,"dFire":13.04,"near":true,"tc":1,"polys":["M222.3,266.0L222.3,273.2L240.3,273.2L240.3,266.0Z"]},{"id":"M32","num":32,"cx":20.22,"cy":227.07,"x":332.2,"y":278.2,"dFire":13.63,"near":true,"tc":2,"polys":["M332.4,274.6L332.4,281.8L350.4,281.7L350.4,274.5Z","M314.0,274.6L314.0,281.8L332.0,281.7L332.0,274.5Z"]},{"id":"M33","num":33,"cx":49.64,"cy":226.81,"x":626.4,"y":280.7,"dFire":13.9,"near":true,"tc":1,"polys":["M617.4,277.1L617.4,284.3L635.4,284.2L635.4,277.0Z"]},{"id":"M34","num":34,"cx":14.18,"cy":226.56,"x":271.8,"y":283.1,"dFire":14.11,"near":true,"tc":1,"polys":["M262.8,279.4L262.8,286.6L280.8,286.6L280.8,279.4Z"]},{"id":"M35","num":35,"cx":66.91,"cy":226.59,"x":799.1,"y":282.8,"dFire":14.15,"near":true,"tc":2,"polys":["M799.3,279.1L799.3,286.3L817.3,286.3L817.3,279.1Z","M781.0,279.1L781.0,286.3L799.0,286.3L799.0,279.1Z"]},{"id":"M36","num":36,"cx":88.87,"cy":226.38,"x":1018.7,"y":284.8,"dFire":14.68,"near":true,"tc":2,"polys":["M1018.8,281.2L1018.8,288.4L1036.8,288.4L1036.8,281.2Z","M1000.5,281.2L1000.5,288.4L1018.5,288.4L1018.5,281.2Z"]},{"id":"M37","num":37,"cx":42.98,"cy":225.75,"x":559.8,"y":290.9,"dFire":14.95,"near":true,"tc":2,"polys":["M560.0,287.3L560.0,294.5L578.0,294.5L578.0,287.3Z","M541.7,287.3L541.7,294.5L559.7,294.5L559.7,287.3Z"]},{"id":"M38","num":38,"cx":4.18,"cy":228.6,"x":171.8,"y":263.5,"dFire":15.04,"near":true,"tc":1,"polys":["M162.8,259.8L162.8,267.0L180.8,267.0L180.8,259.8Z"]},{"id":"M39","num":39,"cx":0.41,"cy":231.03,"x":134.1,"y":240.1,"dFire":15.13,"near":true,"tc":1,"polys":["M125.1,236.5L125.1,243.7L143.1,243.7L143.1,236.5Z"]},{"id":"M40","num":40,"cx":55.9,"cy":225.56,"x":689.0,"y":292.7,"dFire":15.17,"near":true,"tc":1,"polys":["M680.0,289.1L680.0,296.3L698.0,296.3L698.0,289.1Z"]},{"id":"M41","num":41,"cx":61.59,"cy":225.32,"x":745.9,"y":295.0,"dFire":15.4,"near":true,"tc":2,"polys":["M746.1,291.3L746.1,298.6L764.1,298.6L764.1,291.3Z","M727.8,291.3L727.8,298.6L745.8,298.6L745.8,291.3Z"]},{"id":"M42","num":42,"cx":7.4,"cy":225.25,"x":204.0,"y":295.7,"dFire":16.45,"near":false,"tc":1,"polys":["M195.0,292.1L195.0,299.3L213.0,299.3L213.0,292.1Z"]},{"id":"M43","num":43,"cx":27.29,"cy":224.16,"x":402.9,"y":306.2,"dFire":16.63,"near":false,"tc":1,"polys":["M393.9,302.6L393.9,309.8L411.9,309.8L411.9,302.6Z"]},{"id":"M44","num":44,"cx":81.22,"cy":224.09,"x":942.2,"y":306.8,"dFire":16.76,"near":false,"tc":1,"polys":["M933.2,303.3L933.2,310.5L951.2,310.5L951.2,303.3Z"]},{"id":"M45","num":45,"cx":75.34,"cy":223.91,"x":883.4,"y":308.6,"dFire":16.95,"near":false,"tc":2,"polys":["M883.5,304.9L883.5,312.1L901.5,312.1L901.5,304.9Z","M865.2,304.9L865.2,312.1L883.2,312.1L883.2,304.9Z"]},{"id":"M46","num":46,"cx":17.51,"cy":223.62,"x":305.1,"y":311.3,"dFire":17.14,"near":false,"tc":2,"polys":["M305.2,307.7L305.2,314.9L323.2,314.9L323.2,307.7Z","M286.9,307.7L286.9,314.9L304.9,314.9L304.9,307.7Z"]},{"id":"M47","num":47,"cx":-3.79,"cy":231.91,"x":92.1,"y":231.6,"dFire":17.55,"near":false,"tc":2,"polys":["M92.2,228.1L92.3,235.3L110.3,235.3L110.2,228.1Z","M73.9,228.1L73.9,235.3L91.9,235.3L91.9,228.1Z"]},{"id":"M48","num":48,"cx":22.54,"cy":222.06,"x":355.4,"y":326.3,"dFire":18.81,"near":false,"tc":2,"polys":["M355.5,322.8L355.6,330.0L373.6,330.0L373.5,322.8Z","M337.2,322.8L337.2,330.0L355.2,330.0L355.2,322.8Z"]},{"id":"M49","num":49,"cx":1.9,"cy":225.56,"x":149.0,"y":292.7,"dFire":18.84,"near":false,"tc":1,"polys":["M140.0,289.1L140.0,296.3L158.0,296.3L158.0,289.1Z"]},{"id":"M50","num":50,"cx":78.65,"cy":221.47,"x":916.5,"y":332.0,"dFire":19.28,"near":false,"tc":2,"polys":["M916.7,328.5L916.7,335.7L934.7,335.7L934.7,328.5Z","M898.3,328.5L898.3,335.7L916.3,335.7L916.3,328.5Z"]},{"id":"M51","num":51,"cx":28.21,"cy":221.54,"x":412.1,"y":331.3,"dFire":19.35,"near":false,"tc":1,"polys":["M403.1,327.7L403.1,334.9L421.1,334.9L421.1,327.7Z"]},{"id":"M52","num":52,"cx":-1.29,"cy":226.88,"x":117.1,"y":280.0,"dFire":19.45,"near":false,"tc":1,"polys":["M108.1,276.4L108.1,283.7L126.1,283.7L126.1,276.4Z"]},{"id":"M53","num":53,"cx":82.71,"cy":221.43,"x":957.1,"y":332.4,"dFire":19.48,"near":false,"tc":1,"polys":["M948.1,328.8L948.1,336.1L966.1,336.1L966.1,328.8Z"]},{"id":"M54","num":54,"cx":-4.19,"cy":229.31,"x":88.1,"y":256.6,"dFire":19.54,"near":false,"tc":2,"polys":["M88.3,253.1L88.3,260.3L106.3,260.3L106.3,253.1Z","M69.9,253.1L69.9,260.3L87.9,260.3L87.9,253.1Z"]},{"id":"M55","num":55,"cx":4.45,"cy":223.06,"x":174.5,"y":316.7,"dFire":19.64,"near":false,"tc":2,"polys":["M174.6,313.2L174.6,320.4L192.6,320.4L192.6,313.2Z","M156.3,313.2L156.3,320.4L174.3,320.4L174.3,313.2Z"]},{"id":"M56","num":56,"cx":10.5,"cy":220.13,"x":235.0,"y":344.9,"dFire":20.69,"near":false,"tc":1,"polys":["M226.0,341.3L226.0,348.6L244.0,348.5L244.0,341.3Z"]},{"id":"M57","num":57,"cx":18.21,"cy":219.87,"x":312.1,"y":347.4,"dFire":20.83,"near":false,"tc":2,"polys":["M312.3,343.8L312.3,351.1L330.3,351.1L330.3,343.8Z","M293.9,343.8L294.0,351.1L312.0,351.1L311.9,343.8Z"]},{"id":"M58","num":58,"cx":25.04,"cy":219.49,"x":380.4,"y":351.1,"dFire":21.18,"near":false,"tc":2,"polys":["M380.5,347.5L380.5,354.7L398.5,354.7L398.5,347.5Z","M362.2,347.5L362.2,354.7L380.2,354.7L380.2,347.5Z"]},{"id":"M59","num":59,"cx":48.98,"cy":219.53,"x":619.8,"y":350.7,"dFire":21.18,"near":false,"tc":1,"polys":["M610.8,347.0L610.8,354.2L628.8,354.2L628.8,347.0Z"]},{"id":"M60","num":60,"cx":83.44,"cy":218.55,"x":964.4,"y":360.1,"dFire":22.27,"near":false,"tc":2,"polys":["M964.5,356.5L964.5,363.8L982.5,363.7L982.5,356.4Z","M946.2,356.5L946.2,363.8L964.2,363.7L964.2,356.4Z"]},{"id":"M61","num":61,"cx":53.81,"cy":218.28,"x":668.1,"y":362.7,"dFire":22.49,"near":false,"tc":1,"polys":["M659.1,359.1L659.1,366.3L677.1,366.2L677.1,359.0Z"]},{"id":"M62","num":62,"cx":71.97,"cy":218.12,"x":849.7,"y":364.2,"dFire":22.66,"near":false,"tc":2,"polys":["M849.8,360.7L849.8,367.9L867.8,367.9L867.8,360.7Z","M831.5,360.7L831.5,367.9L849.5,367.9L849.5,360.7Z"]},{"id":"M63","num":63,"cx":60.4,"cy":218.04,"x":734.0,"y":365.0,"dFire":22.7,"near":false,"tc":1,"polys":["M725.0,361.3L725.0,368.6L743.0,368.6L743.0,361.3Z"]},{"id":"M64","num":64,"cx":77.46,"cy":218.04,"x":904.6,"y":365.0,"dFire":22.77,"near":false,"tc":1,"polys":["M895.6,361.4L895.6,368.7L913.6,368.6L913.6,361.3Z"]},{"id":"M65","num":65,"cx":6.42,"cy":218.12,"x":194.2,"y":364.2,"dFire":23.52,"near":false,"tc":2,"polys":["M194.3,360.7L194.4,367.9L212.4,367.9L212.3,360.7Z","M176.0,360.7L176.0,367.9L194.0,367.9L194.0,360.7Z"]},{"id":"M66","num":66,"cx":-5.18,"cy":223.4,"x":78.2,"y":313.5,"dFire":24.57,"near":false,"tc":1,"polys":["M69.2,309.9L69.2,317.1L87.2,317.0L87.2,309.8Z"]},{"id":"M67","num":67,"cx":54.56,"cy":215.4,"x":675.6,"y":390.4,"dFire":25.33,"near":false,"tc":1,"polys":["M666.6,386.8L666.6,394.0L684.6,394.0L684.6,386.8Z"]},{"id":"M68","num":68,"cx":-0.61,"cy":219.09,"x":123.9,"y":354.9,"dFire":25.6,"near":false,"tc":1,"polys":["M114.9,351.3L114.9,358.6L132.9,358.5L132.9,351.2Z"]},{"id":"M69","num":69,"cx":48.04,"cy":214.97,"x":610.4,"y":394.5,"dFire":25.77,"near":false,"tc":1,"polys":["M601.4,390.9L601.4,398.1L619.4,398.1L619.4,390.9Z"]},{"id":"M70","num":70,"cx":41.47,"cy":213.63,"x":544.7,"y":407.4,"dFire":27.13,"near":false,"tc":1,"polys":["M535.7,403.8L535.7,411.0L553.7,411.0L553.7,403.8Z"]},{"id":"M71","num":71,"cx":-5.42,"cy":220.19,"x":75.8,"y":344.3,"dFire":27.3,"near":false,"tc":2,"polys":["M76.0,340.8L76.0,348.0L94.0,348.0L94.0,340.8Z","M57.7,340.8L57.7,348.0L75.7,348.0L75.7,340.8Z"]},{"id":"M72","num":72,"cx":75.13,"cy":212.5,"x":881.3,"y":418.3,"dFire":28.3,"near":false,"tc":1,"polys":["M872.3,414.6L872.3,421.8L890.3,421.8L890.3,414.6Z"]},{"id":"M73","num":73,"cx":54.27,"cy":212.0,"x":672.7,"y":423.1,"dFire":28.74,"near":false,"tc":1,"polys":["M663.6,419.5L663.7,426.7L681.7,426.7L681.6,419.5Z"]},{"id":"M74","num":74,"cx":69.88,"cy":210.99,"x":828.8,"y":432.8,"dFire":29.85,"near":false,"tc":2,"polys":["M829.0,429.2L829.0,436.4L847.0,436.4L847.0,429.2Z","M810.7,429.2L810.7,436.4L828.7,436.4L828.7,429.2Z"]},{"id":"M75","num":75,"cx":49.16,"cy":210.65,"x":621.6,"y":436.1,"dFire":30.06,"near":false,"tc":1,"polys":["M612.6,432.5L612.6,439.7L630.6,439.7L630.6,432.5Z"]},{"id":"M76","num":76,"cx":69.01,"cy":208.35,"x":820.1,"y":458.2,"dFire":32.43,"near":false,"tc":2,"polys":["M820.3,454.5L820.3,461.7L838.3,461.7L838.3,454.5Z","M801.9,454.5L801.9,461.7L819.9,461.7L819.9,454.5Z"]}]};

  var STORAGE_PREFIX = "paellas:mapLayout:v1:";
  var COLOR_MODE_STORAGE = "paellas:mapColorMode:v1";

  var slotsById = {};
  MAP_DATA.slots.forEach(function (s) { slotsById[s.id] = s; });
  var fuegosById = {};
  MAP_DATA.fuegos.forEach(function (f) { fuegosById[f.id] = f; });

  var viewState = {
    zoom: 1,
    panX: 0,
    panY: 0,
    hoverGroupId: "",
    colorMode: (function () {
      try { return localStorage.getItem(COLOR_MODE_STORAGE) === "payment" ? "payment" : "fire"; }
      catch (e) { return "fire"; }
    })(),
    lastAssignments: null,
    lastSheetKey: ""
  };

  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function storageKeyForSheet(spreadsheetId, sheetTitle) {
    return STORAGE_PREFIX + String(spreadsheetId || "local") + "::" + String(sheetTitle || "default");
  }

  function loadStoredOverrides(sheetKey) {
    try {
      var raw = localStorage.getItem(sheetKey);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveStoredOverrides(sheetKey, overrides) {
    try {
      if (!overrides || !Object.keys(overrides).length) {
        localStorage.removeItem(sheetKey);
      } else {
        localStorage.setItem(sheetKey, JSON.stringify(overrides));
      }
    } catch (e) {}
  }

  function normalizeCompare(v) {
    return String(v || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function classifyFireKind(raw) {
    var s = normalizeCompare(raw);
    if (!s || s === "por confirmar" || s === "sin valor") return "";
    if (s.indexOf("compart") !== -1) return "shared";
    if (s.indexOf("torra") !== -1) return "torra";
    if (s.indexOf("paella") !== -1 || /^s[ií]\b/.test(s)) return "paella";
    if (s.indexOf("no") !== -1 || s.indexOf("❌") !== -1) return "no";
    return "";
  }

  function resolveGroupFireInfo(group) {
    var grantedRaw = group && group.firePointGranted ? group.firePointGranted.value : "";
    var requestedRaw = group && group.firePoint ? group.firePoint.value : "";
    var grantedKind = classifyFireKind(grantedRaw);
    var requestedKind = classifyFireKind(requestedRaw);
    var kind = grantedKind || requestedKind || "no";
    var hasFire = kind === "paella" || kind === "torra" || kind === "shared";
    return {
      kind: kind,
      hasFire: hasFire,
      isGranted: grantedKind === "paella" || grantedKind === "torra" || grantedKind === "shared"
    };
  }

  function resolveGroupPayClass(group) {
    var raw = normalizeCompare(group && group.payment ? group.payment.status : "");
    if (raw.indexOf("pagad") !== -1) return "paid";
    if (raw.indexOf("petici") !== -1) return "req";
    if (raw.indexOf("parcial") !== -1 || raw.indexOf("pendient") !== -1) return "pending";
    return "pending";
  }

  function shortFirstName(group, fallbackIndex) {
    var lead = group && group.responsible && group.responsible.name ? String(group.responsible.name).trim() : "";
    var title = group && group.title ? String(group.title).trim() : "";
    var src = lead || title || ("G" + (fallbackIndex + 1));
    var first = src.split(/\s+/)[0] || src;
    return first.slice(0, 7);
  }

  function distanceMeters(a, b) {
    if (!a || !b) return null;
    return Math.hypot(a.cx - b.cx, a.cy - b.cy);
  }

  function computeAssignments(groups, sheetKey) {
    var list = Array.isArray(groups) ? groups : [];
    var overrides = loadStoredOverrides(sheetKey);
    var usedSlots = {};
    var usedFuegos = {};
    var items = [];
    var byGroupId = {};

    var fireGroups = [];
    var noFireGroups = [];

    list.forEach(function (group, index) {
      var fireInfo = resolveGroupFireInfo(group);
      var item = {
        group: group,
        groupId: String(group.id || ("group-" + index)),
        num: index + 1,
        ppl: Number(group.attendeeCount) || 1,
        fireKind: fireInfo.kind,
        hasFire: fireInfo.hasFire,
        isGranted: fireInfo.isGranted,
        payClass: resolveGroupPayClass(group),
        shortName: shortFirstName(group, index),
        slot: null,
        fuego: null,
        dist: null,
        manualSlot: false,
        manualFuego: false
      };
      items.push(item);
      byGroupId[item.groupId] = item;
    });

    // 1. Respect valid manual overrides first
    items.forEach(function (item) {
      var ov = overrides[item.groupId];
      if (!ov) return;
      if (ov.slotId && slotsById[ov.slotId] && !usedSlots[ov.slotId]) {
        item.slot = slotsById[ov.slotId];
        item.manualSlot = true;
        usedSlots[ov.slotId] = item.groupId;
      }
      if (item.hasFire && ov.fuegoId && fuegosById[ov.fuegoId] && !usedFuegos[ov.fuegoId]) {
        item.fuego = fuegosById[ov.fuegoId];
        item.manualFuego = true;
        usedFuegos[ov.fuegoId] = item.groupId;
      }
    });

    items.forEach(function (item) {
      if (item.hasFire) fireGroups.push(item);
      else noFireGroups.push(item);
    });

    // Helper: pick best slot for fire group (closest to fuegos, preferring double tables if >= 11 attendees)
    var slotsAsc = MAP_DATA.slots; // already sorted by dFire asc
    var slotsDesc = MAP_DATA.slots.slice().reverse();

    fireGroups.forEach(function (item) {
      if (item.slot) return;
      var preferDouble = item.ppl >= 11;
      var chosen = null;
      // Search closest window first so larger groups stay very near the fires
      var candidatePool = [];
      for (var i = 0; i < slotsAsc.length; i++) {
        if (!usedSlots[slotsAsc[i].id]) candidatePool.push(slotsAsc[i]);
      }
      if (preferDouble) {
        for (var j = 0; j < Math.min(candidatePool.length, 10); j++) {
          if (candidatePool[j].tc >= 2) { chosen = candidatePool[j]; break; }
        }
      }
      if (!chosen && candidatePool.length) chosen = candidatePool[0];
      if (chosen) {
        item.slot = chosen;
        usedSlots[chosen.id] = item.groupId;
      }
    });

    // Non-fire groups go to the slots furthest from Zona de Fuegos (Zona Sur)
    noFireGroups.forEach(function (item) {
      if (item.slot) return;
      var preferDouble = item.ppl >= 11;
      var candidatePool = [];
      for (var i = 0; i < slotsDesc.length; i++) {
        if (!usedSlots[slotsDesc[i].id]) candidatePool.push(slotsDesc[i]);
      }
      var chosen = null;
      if (preferDouble) {
        for (var j = 0; j < Math.min(candidatePool.length, 10); j++) {
          if (candidatePool[j].tc >= 2) { chosen = candidatePool[j]; break; }
        }
      }
      if (!chosen && candidatePool.length) chosen = candidatePool[0];
      if (chosen) {
        item.slot = chosen;
        usedSlots[chosen.id] = item.groupId;
      }
    });

    // Pair every fire group that has a slot with its nearest free fire spot in Zona de Fuegos
    fireGroups.forEach(function (item) {
      if (!item.slot || item.fuego) return;
      var bestF = null;
      var bestD = Infinity;
      for (var i = 0; i < MAP_DATA.fuegos.length; i++) {
        var fg = MAP_DATA.fuegos[i];
        if (usedFuegos[fg.id]) continue;
        var d = distanceMeters(item.slot, fg);
        if (d < bestD) {
          bestD = d;
          bestF = fg;
        }
      }
      if (bestF) {
        item.fuego = bestF;
        usedFuegos[bestF.id] = item.groupId;
      }
    });

    items.forEach(function (item) {
      if (item.slot && item.fuego) {
        item.dist = distanceMeters(item.slot, item.fuego);
      } else if (item.slot) {
        item.dist = item.slot.dFire;
      }
    });

    return {
      items: items,
      byGroupId: byGroupId,
      usedSlots: usedSlots,
      usedFuegos: usedFuegos,
      fireCount: fireGroups.length,
      noFireCount: noFireGroups.length,
      nearFireCount: fireGroups.filter(function (it) { return it.slot && it.slot.near; }).length,
      freeSlotCount: Math.max(0, MAP_DATA.slots.length - Object.keys(usedSlots).length),
      freeFuegoCount: Math.max(0, MAP_DATA.fuegos.length - Object.keys(usedFuegos).length)
    };
  }

  function formatDist(meters) {
    if (meters == null || !isFinite(meters)) return "—";
    return meters.toFixed(1).replace(".", ",") + " m";
  }

  function buildSvgMarkup(assignments, options) {
    var opts = options || {};
    var visibleSet = opts.visibleGroupIds || null;
    var selectedId = opts.selectedGroupId ? String(opts.selectedGroupId) : "";
    var activeHighlightId = selectedId || viewState.hoverGroupId || "";
    var colorMode = viewState.colorMode === "payment" ? "payment" : "fire";

    var parts = [];
    var fb = MAP_DATA.fireBand;
    var nb = MAP_DATA.nearBand;
    var sb = MAP_DATA.southBand;
    var lb = MAP_DATA.labels;

    // Zone backdrop bands
    parts.push('<rect x="' + fb[0] + '" y="' + fb[1] + '" width="' + fb[2] + '" height="' + fb[3] + '" rx="10" class="pmap-fire-zone-bg"/>');
    parts.push('<rect x="' + nb[0] + '" y="' + nb[1] + '" width="' + nb[2] + '" height="' + nb[3] + '" rx="12" class="pmap-prox-band"/>');
    parts.push('<rect x="' + sb[0] + '" y="' + sb[1] + '" width="' + sb[2] + '" height="' + sb[3] + '" rx="12" class="pmap-south-band"/>');

    // DWG architectural geometry
    parts.push('<path d="' + MAP_DATA.paths + '" class="pmap-paths"/>');
    parts.push('<path d="' + MAP_DATA.buildings + '" class="pmap-buildings"/>');
    parts.push('<path d="' + MAP_DATA.vallas + '" class="pmap-vallas"/>');
    parts.push('<path d="' + MAP_DATA.services + '" class="pmap-services"/>');
    parts.push('<path d="' + MAP_DATA.fireGrid + '" class="pmap-fire-grid"/>');
    parts.push('<path d="' + MAP_DATA.stage + '" class="pmap-stage"/>');

    MAP_DATA.trees.forEach(function (t) {
      parts.push('<circle cx="' + t[0] + '" cy="' + t[1] + '" r="' + t[2] + '" class="pmap-tree"/>');
    });
    MAP_DATA.wcs.forEach(function (w) {
      parts.push('<rect x="' + (w[0] - 4.5).toFixed(1) + '" y="' + (w[1] - 4.5).toFixed(1) + '" width="9" height="9" rx="2" class="pmap-wc"/>');
    });
    MAP_DATA.lena.forEach(function (l) {
      parts.push('<circle cx="' + l[0] + '" cy="' + l[1] + '" r="6" class="pmap-lena"/>');
      parts.push('<text x="' + l[0] + '" y="' + (l[1] + 13).toFixed(1) + '" class="pmap-micro-label" text-anchor="middle">Leña</text>');
    });

    // Zone headers & POIs
    parts.push('<text x="' + lb.zoneFireHeading[0] + '" y="' + lb.zoneFireHeading[1] + '" class="pmap-zone-heading" text-anchor="middle">ZONA DE FUEGOS · 56 PUESTOS (NORTE / SUR)</text>');
    parts.push('<rect x="' + lb.zoneNearChip[0] + '" y="' + lb.zoneNearChip[1] + '" width="138" height="18" rx="9" class="pmap-zone-chip is-warm"/>');
    parts.push('<text x="' + (lb.zoneNearChip[0] + 69) + '" y="' + (lb.zoneNearChip[1] + 12.3) + '" class="pmap-zone-chip-txt is-warm" text-anchor="middle">ZONA CON FUEGO · CERCA</text>');
    parts.push('<rect x="' + lb.zoneSouthChip[0] + '" y="' + lb.zoneSouthChip[1] + '" width="128" height="18" rx="9" class="pmap-zone-chip"/>');
    parts.push('<text x="' + (lb.zoneSouthChip[0] + 64) + '" y="' + (lb.zoneSouthChip[1] + 12.3) + '" class="pmap-zone-chip-txt" text-anchor="middle">ZONA SUR · SIN FUEGO</text>');

    parts.push('<text x="' + lb.escenario[0] + '" y="' + lb.escenario[1] + '" class="pmap-poi" text-anchor="middle">ESCENARIO</text>');
    parts.push('<text x="' + lb.barra[0] + '" y="' + lb.barra[1] + '" class="pmap-poi-sm" text-anchor="middle">Barra</text>');
    parts.push('<text x="' + lb.control[0] + '" y="' + lb.control[1] + '" class="pmap-poi-sm" text-anchor="middle">Control acceso</text>');
    parts.push('<text x="' + lb.agua[0] + '" y="' + lb.agua[1] + '" class="pmap-poi-sm" text-anchor="middle">Agua</text>');
    parts.push('<text x="' + lb.wcTop[0] + '" y="' + lb.wcTop[1] + '" class="pmap-poi-sm" text-anchor="middle">WC</text>');
    parts.push('<text x="' + lb.wcRight[0] + '" y="' + lb.wcRight[1] + '" class="pmap-poi-sm" text-anchor="middle">WC</text>');
    parts.push('<text x="' + lb.salidaEmerg[0] + '" y="' + lb.salidaEmerg[1] + '" class="pmap-poi-sm">Salida emergencia</text>');
    parts.push('<text x="' + lb.salida1[0] + '" y="' + lb.salida1[1] + '" class="pmap-poi-sm" text-anchor="middle">Salida</text>');
    parts.push('<text x="' + lb.salida2[0] + '" y="' + lb.salida2[1] + '" class="pmap-poi-sm" text-anchor="middle">Salida</text>');

    // Free fire spots
    MAP_DATA.fuegos.forEach(function (fg) {
      if (assignments.usedFuegos[fg.id]) return;
      parts.push('<circle cx="' + fg.x + '" cy="' + fg.y + '" r="5.2" class="pmap-fuego-dot is-free"><title>Puesto libre F' + fg.num + ' (' + fg.row + ')</title></circle>');
    });

    // Assigned fire spots
    assignments.items.forEach(function (item) {
      if (!item.fuego) return;
      var fg = item.fuego;
      var dimmed = visibleSet && !visibleSet[item.groupId];
      var isSel = activeHighlightId && item.groupId === activeHighlightId;
      var toneCls = colorMode === "payment" ? ("pay-" + item.payClass) : ("is-" + item.fireKind);
      var r = isSel ? 8.2 : 5.9;
      var titleText = "F" + fg.num + "·" + fg.row + " — #" + item.num + " " + (item.group.title || "");
      parts.push('<g class="pmap-hit' + (dimmed ? " is-dimmed" : "") + '" data-map-group-id="' + escapeHtml(item.groupId) + '">');
      parts.push('<circle cx="' + fg.x + '" cy="' + fg.y + '" r="' + r + '" class="pmap-fuego-dot ' + toneCls + (isSel ? " is-selected" : "") + '"><title>' + escapeHtml(titleText) + '</title></circle>');
      if (isSel) {
        parts.push('<text x="' + fg.x + '" y="' + (fg.y + 3) + '" class="pmap-fuego-num is-selected" text-anchor="middle">' + fg.num + '</text>');
      }
      parts.push("</g>");
    });

    // Connector line for hovered or selected group
    if (activeHighlightId) {
      var activeItem = assignments.byGroupId[activeHighlightId];
      if (activeItem && activeItem.slot && activeItem.fuego) {
        var x1 = activeItem.slot.x, y1 = activeItem.slot.y;
        var x2 = activeItem.fuego.x, y2 = activeItem.fuego.y;
        var cxm = ((x1 + x2) / 2 - 14).toFixed(1);
        var cym = ((y1 + y2) / 2).toFixed(1);
        parts.push('<path d="M ' + x1 + ',' + y1 + ' Q ' + cxm + ',' + cym + ' ' + x2 + ',' + y2 + '" class="pmap-connector"/>');
      }
    }

    // Free tables
    MAP_DATA.slots.forEach(function (slot) {
      if (assignments.usedSlots[slot.id]) return;
      var tip = "Mesa libre " + slot.id + " (" + slot.tc + (slot.tc === 1 ? " mesa" : " mesas") + " · a " + formatDist(slot.dFire) + " de fuegos)";
      parts.push('<g class="pmap-free-slot" data-map-free-slot="' + slot.id + '"><title>' + escapeHtml(tip) + "</title>");
      slot.polys.forEach(function (d) {
        parts.push('<path d="' + d + '" class="pmap-table is-free"/>');
      });
      parts.push("</g>");
    });

    // Occupied tables + numbered pill badges
    assignments.items.forEach(function (item) {
      if (!item.slot) return;
      var sl = item.slot;
      var dimmed = visibleSet && !visibleSet[item.groupId];
      var isSel = activeHighlightId && item.groupId === activeHighlightId;
      var toneCls = colorMode === "payment" ? ("pay-" + item.payClass) : ("is-" + item.fireKind);
      var label = "#" + item.num;
      var tip = "#" + item.num + " " + (item.group.title || "") + " (" + item.ppl + " pers. · " + sl.id + (item.fuego ? " · F" + item.fuego.num + " " + item.fuego.row : "") + ")";

      parts.push('<g class="pmap-hit pmap-group-node' + (dimmed ? " is-dimmed" : "") + (isSel ? " is-selected" : "") + '" data-map-group-id="' + escapeHtml(item.groupId) + '" role="button" tabindex="0" aria-label="' + escapeHtml(tip) + '">');
      parts.push("<title>" + escapeHtml(tip) + "</title>");
      sl.polys.forEach(function (d) {
        parts.push('<path d="' + d + '" class="pmap-table ' + toneCls + (isSel ? " is-selected" : "") + '"/>');
      });
      parts.push('<g class="pmap-slot-label" transform="translate(' + sl.x + ',' + sl.y + ')">');
      parts.push('<rect x="-17" y="-9.5" width="34" height="18" rx="9" class="pmap-pill-bg ' + toneCls + (isSel ? " is-selected" : "") + '"/>');
      parts.push('<circle cx="-9.5" cy="-0.5" r="2.8" class="pmap-pay-dot pay-' + item.payClass + '"/>');
      parts.push('<text x="4" y="2.8" text-anchor="middle" class="pmap-pill-txt">' + label + "</text>");
      parts.push("</g></g>");
    });

    return '<svg class="paella-map-svg" viewBox="0 0 ' + MAP_DATA.w + " " + MAP_DATA.h + '" xmlns="http://www.w3.org/2000/svg">' +
      '<g class="pmap-viewport" transform="translate(' + viewState.panX.toFixed(1) + "," + viewState.panY.toFixed(1) + ") scale(" + viewState.zoom.toFixed(3) + ')">' +
      parts.join("") +
      "</g></svg>";
  }

  function applyTransformOnly(container) {
    var vp = container && container.querySelector(".pmap-viewport");
    if (vp) {
      vp.setAttribute("transform", "translate(" + viewState.panX.toFixed(1) + "," + viewState.panY.toFixed(1) + ") scale(" + viewState.zoom.toFixed(3) + ")");
    }
    var zoomLabel = container && container.querySelector("[data-map-zoom-label]");
    if (zoomLabel) {
      zoomLabel.textContent = Math.round(viewState.zoom * 100) + "%";
    }
  }

  function clampZoom(z) {
    return Math.max(0.85, Math.min(3.5, z));
  }

  function clampPan(container) {
    var maxPanX = MAP_DATA.w * 0.45 * viewState.zoom;
    var maxPanY = MAP_DATA.h * 0.45 * viewState.zoom;
    viewState.panX = Math.max(-maxPanX, Math.min(maxPanX, viewState.panX));
    viewState.panY = Math.max(-maxPanY, Math.min(maxPanY, viewState.panY));
    applyTransformOnly(container);
  }

  function setZoomAtCenter(container, nextZoom) {
    var oldZoom = viewState.zoom;
    var nz = clampZoom(nextZoom);
    if (nz === oldZoom) return;
    var cx = MAP_DATA.w / 2;
    var cy = MAP_DATA.h / 2;
    viewState.panX = cx - (cx - viewState.panX) * (nz / oldZoom);
    viewState.panY = cy - (cy - viewState.panY) * (nz / oldZoom);
    viewState.zoom = nz;
    if (nz <= 1.01) {
      viewState.zoom = 1;
      viewState.panX = 0;
      viewState.panY = 0;
    }
    clampPan(container);
  }

  function resetView(container) {
    viewState.zoom = 1;
    viewState.panX = 0;
    viewState.panY = 0;
    applyTransformOnly(container);
  }

  function bindMapInteractions(container, handlers) {
    if (container.dataset.pmapBound === "1") return;
    container.dataset.pmapBound = "1";

    var dragState = null;
    var suppressNextClick = false;

    container.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (e.target.closest(".pmap-zoom-bar, .pmap-color-toggle, button")) return;
      dragState = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origPanX: viewState.panX,
        origPanY: viewState.panY,
        moved: false
      };
    });

    container.addEventListener("pointermove", function (e) {
      if (dragState && dragState.id === e.pointerId) {
        var dx = e.clientX - dragState.startX;
        var dy = e.clientY - dragState.startY;
        if (Math.hypot(dx, dy) > 5) dragState.moved = true;
        if (dragState.moved) {
          var svg = container.querySelector(".paella-map-svg");
          var rect = svg ? svg.getBoundingClientRect() : null;
          var scaleX = rect && rect.width ? (MAP_DATA.w / rect.width) : 1;
          var scaleY = rect && rect.height ? (MAP_DATA.h / rect.height) : 1;
          viewState.panX = dragState.origPanX + dx * scaleX;
          viewState.panY = dragState.origPanY + dy * scaleY;
          clampPan(container);
          return;
        }
      }
      var hit = e.target.closest("[data-map-group-id]");
      var nextHover = hit ? String(hit.dataset.mapGroupId || "") : "";
      if (nextHover !== viewState.hoverGroupId) {
        viewState.hoverGroupId = nextHover;
        if (handlers.onRedraw) handlers.onRedraw();
      }
    });

    container.addEventListener("pointerup", function (e) {
      if (dragState && dragState.id === e.pointerId && dragState.moved) {
        suppressNextClick = true;
        setTimeout(function () { suppressNextClick = false; }, 60);
      }
      dragState = null;
    });

    container.addEventListener("pointerleave", function () {
      dragState = null;
      if (viewState.hoverGroupId) {
        viewState.hoverGroupId = "";
        if (handlers.onRedraw) handlers.onRedraw();
      }
    });

    container.addEventListener("wheel", function (e) {
      if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 4) return;
      var svg = container.querySelector(".paella-map-svg");
      if (!svg) return;
      e.preventDefault();
      var rect = svg.getBoundingClientRect();
      var factor = e.deltaY < 0 ? 1.18 : (1 / 1.18);
      var oldZoom = viewState.zoom;
      var nextZoom = clampZoom(oldZoom * factor);
      if (nextZoom === oldZoom) return;
      var svgX = rect.width ? ((e.clientX - rect.left) / rect.width) * MAP_DATA.w : MAP_DATA.w / 2;
      var svgY = rect.height ? ((e.clientY - rect.top) / rect.height) * MAP_DATA.h : MAP_DATA.h / 2;
      viewState.panX = svgX - (svgX - viewState.panX) * (nextZoom / oldZoom);
      viewState.panY = svgY - (svgY - viewState.panY) * (nextZoom / oldZoom);
      viewState.zoom = nextZoom;
      if (nextZoom <= 1.01) {
        viewState.zoom = 1;
        viewState.panX = 0;
        viewState.panY = 0;
      }
      clampPan(container);
    }, { passive: false });

    container.addEventListener("click", function (e) {
      if (suppressNextClick) return;
      var zoomBtn = e.target.closest("[data-map-zoom]");
      if (zoomBtn) {
        var act = zoomBtn.dataset.mapZoom;
        if (act === "in") setZoomAtCenter(container, viewState.zoom * 1.25);
        else if (act === "out") setZoomAtCenter(container, viewState.zoom / 1.25);
        else resetView(container);
        return;
      }
      var colorBtn = e.target.closest("[data-map-color]");
      if (colorBtn) {
        viewState.colorMode = colorBtn.dataset.mapColor === "payment" ? "payment" : "fire";
        try { localStorage.setItem(COLOR_MODE_STORAGE, viewState.colorMode); } catch (err) {}
        if (handlers.onRedraw) handlers.onRedraw();
        return;
      }
      var hit = e.target.closest("[data-map-group-id]");
      if (hit && handlers.onSelectGroup) {
        handlers.onSelectGroup(String(hit.dataset.mapGroupId || ""));
      }
    });

    container.addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      var hit = e.target.closest("[data-map-group-id]");
      if (hit && handlers.onSelectGroup) {
        e.preventDefault();
        handlers.onSelectGroup(String(hit.dataset.mapGroupId || ""));
      }
    });
  }

  function render(container, opts) {
    if (!container) return null;
    var cfg = opts || {};
    var groups = Array.isArray(cfg.groups) ? cfg.groups : [];
    var filtered = Array.isArray(cfg.filteredGroups) ? cfg.filteredGroups : groups;
    var sheetKey = storageKeyForSheet(cfg.spreadsheetId, cfg.sheetTitle);
    var assignments = computeAssignments(groups, sheetKey);
    viewState.lastAssignments = assignments;
    viewState.lastSheetKey = sheetKey;

    var visibleSet = null;
    if (filtered.length !== groups.length) {
      visibleSet = {};
      filtered.forEach(function (g) { visibleSet[String(g.id)] = true; });
    }

    var selectedId = cfg.selectedGroupId ? String(cfg.selectedGroupId) : "";
    var svgMarkup = buildSvgMarkup(assignments, {
      visibleGroupIds: visibleSet,
      selectedGroupId: selectedId
    });

    var colorMode = viewState.colorMode === "payment" ? "payment" : "fire";
    var nearMsg = groups.length === 0
      ? ("Sin grupos todavía · Plano ETSIADI con <strong>" + MAP_DATA.slots.length + " zonas de mesa</strong> y <strong>" + MAP_DATA.fuegos.length + " puestos de fuego</strong> disponibles")
      : (assignments.fireCount
        ? ("<strong>" + assignments.nearFireCount + " de " + assignments.fireCount + " mesas con fuego</strong> en la zona cercana a los " + MAP_DATA.fuegos.length + " puestos de fuego")
        : ("Plano ETSIADI · <strong>" + MAP_DATA.slots.length + " zonas de mesa</strong> (" + MAP_DATA.fuegos.length + " puestos de fuego)"));
    if (filtered.length !== groups.length) {
      nearMsg += " · Mostrando " + filtered.length + " de " + groups.length;
    }

    var legendHtml = colorMode === "payment"
      ? ('<span class="pmap-leg-item"><i class="pmap-swatch is-paid"></i>Pagado</span>' +
         '<span class="pmap-leg-item"><i class="pmap-swatch is-pending"></i>Pendiente / parcial</span>' +
         '<span class="pmap-leg-item"><i class="pmap-swatch is-req"></i>Petición</span>' +
         '<span class="pmap-leg-item"><i class="pmap-swatch is-free"></i>Libre (' + assignments.freeSlotCount + ')</span>')
      : ('<span class="pmap-leg-item"><i class="pmap-swatch is-paella"></i>Zona cercana · Paella</span>' +
         '<span class="pmap-leg-item"><i class="pmap-swatch is-torra"></i>Torrá</span>' +
         '<span class="pmap-leg-item"><i class="pmap-swatch is-shared"></i>Compartido</span>' +
         '<span class="pmap-leg-item"><i class="pmap-swatch is-no"></i>Zona sur · Sin fuego (' + assignments.noFireCount + ')</span>' +
         '<span class="pmap-leg-item"><i class="pmap-swatch is-free"></i>Libres (' + assignments.freeSlotCount + ' mesas · ' + assignments.freeFuegoCount + ' fuegos)</span>');

    var inner =
      '<div class="pmap-note-bar">' +
        '<span class="pmap-note-text">' + nearMsg + ' · Pulsa una mesa para abrir su grupo</span>' +
        '<div class="pmap-color-toggle" role="group" aria-label="Colorear mesas por">' +
          '<button type="button" data-map-color="fire" class="' + (colorMode === "fire" ? "active" : "") + '">Color: Fuego</button>' +
          '<button type="button" data-map-color="payment" class="' + (colorMode === "payment" ? "active" : "") + '">Color: Pago</button>' +
        '</div>' +
      '</div>' +
      '<div class="pmap-stage-wrap">' +
        svgMarkup +
        '<div class="pmap-zoom-bar">' +
          '<button type="button" class="pmap-zoom-btn" data-map-zoom="out" aria-label="Alejar">−</button>' +
          '<button type="button" class="pmap-zoom-btn is-readout" data-map-zoom="reset" data-map-zoom-label>' + Math.round(viewState.zoom * 100) + '%</button>' +
          '<button type="button" class="pmap-zoom-btn" data-map-zoom="in" aria-label="Acercar">+</button>' +
        '</div>' +
      '</div>' +
      '<div class="pmap-foot">' +
        '<div class="pmap-legend">' + legendHtml + '</div>' +
        '<span class="pmap-hint">Al pulsar o pasar por un grupo se muestra la ficha completa y su puesto de fuego emparejado</span>' +
      '</div>';

    container.innerHTML = inner;

    bindMapInteractions(container, {
      onSelectGroup: cfg.onSelectGroup,
      onRedraw: function () { render(container, cfg); }
    });

    return assignments;
  }

  function packFireGroupsNearFires(groups, spreadsheetId, sheetTitle) {
    var sheetKey = storageKeyForSheet(spreadsheetId, sheetTitle);
    // Clear manual slot/fire overrides so optimal proximity assignment runs cleanly
    saveStoredOverrides(sheetKey, {});
    return computeAssignments(groups, sheetKey);
  }

  function assignGroupSlot(spreadsheetId, sheetTitle, groupId, nextSlotId, groups) {
    var sheetKey = storageKeyForSheet(spreadsheetId, sheetTitle);
    var cur = computeAssignments(groups, sheetKey);
    var overrides = loadStoredOverrides(sheetKey);
    var item = cur.byGroupId[groupId];
    if (!item || !slotsById[nextSlotId]) return cur;
    var oldSlotId = item.slot ? item.slot.id : "";
    var occupantGroupId = cur.usedSlots[nextSlotId];
    if (!overrides[groupId]) overrides[groupId] = {};
    overrides[groupId].slotId = nextSlotId;
    // If target slot already had a group, swap nicely!
    if (occupantGroupId && occupantGroupId !== groupId && oldSlotId) {
      if (!overrides[occupantGroupId]) overrides[occupantGroupId] = {};
      overrides[occupantGroupId].slotId = oldSlotId;
    }
    // Re-pair nearest fire spot if group has fire and no manual fuego override
    if (item.hasFire && !overrides[groupId].fuegoId) {
      delete overrides[groupId].fuegoId;
    }
    saveStoredOverrides(sheetKey, overrides);
    return computeAssignments(groups, sheetKey);
  }

  function assignGroupFuego(spreadsheetId, sheetTitle, groupId, nextFuegoId, groups) {
    var sheetKey = storageKeyForSheet(spreadsheetId, sheetTitle);
    var cur = computeAssignments(groups, sheetKey);
    var overrides = loadStoredOverrides(sheetKey);
    var item = cur.byGroupId[groupId];
    if (!item || !item.hasFire || !fuegosById[nextFuegoId]) return cur;
    var oldFuegoId = item.fuego ? item.fuego.id : "";
    var occupantGroupId = cur.usedFuegos[nextFuegoId];
    if (!overrides[groupId]) overrides[groupId] = {};
    overrides[groupId].fuegoId = nextFuegoId;
    if (occupantGroupId && occupantGroupId !== groupId && oldFuegoId) {
      if (!overrides[occupantGroupId]) overrides[occupantGroupId] = {};
      overrides[occupantGroupId].fuegoId = oldFuegoId;
    }
    saveStoredOverrides(sheetKey, overrides);
    return computeAssignments(groups, sheetKey);
  }

  function syncGroupPopupPlacement(card, groupId, ctx) {
    if (!card) return;
    var body = card.querySelector(":scope > .sheet-group-body");
    if (!body) return;
    var fireSection = null;
    Array.prototype.forEach.call(body.querySelectorAll(".group-panel-section"), function (sec) {
      var h = sec.querySelector(".group-panel-h3");
      if (h && /fuego/i.test(h.textContent)) fireSection = sec;
    });
    if (!fireSection) return;

    var sheetKey = storageKeyForSheet(ctx.spreadsheetId, ctx.sheetTitle);
    var assignments = viewState.lastAssignments && viewState.lastSheetKey === sheetKey
      ? viewState.lastAssignments
      : computeAssignments(ctx.groups, sheetKey);
    var item = assignments.byGroupId[String(groupId)];
    if (!item) return;

    var wrap = fireSection.querySelector(".pmap-popup-loc-grid");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "sheet-group-inline-grid pmap-popup-loc-grid";
      fireSection.appendChild(wrap);
    }

    var canEdit = !!ctx.canEdit;
    var slotOptions = MAP_DATA.slots.map(function (sl) {
      var occId = assignments.usedSlots[sl.id];
      var occ = occId ? assignments.byGroupId[occId] : null;
      var zoneShort = sl.near ? "Cerca" : "Sur";
      var statusNote = !occ
        ? ("Libre · " + sl.tc + "m · " + formatDist(sl.dFire))
        : (occ.groupId === item.groupId
          ? ("Actual · " + formatDist(sl.dFire))
          : ("Cambiar #" + occ.num));
      return '<option value="' + sl.id + '"' + (item.slot && item.slot.id === sl.id ? " selected" : "") + ">" +
        escapeHtml(sl.id + " (" + zoneShort + ") · " + statusNote) +
        "</option>";
    }).join("");

    var fuegoFieldHtml = "";
    if (item.hasFire) {
      var fuegoOptions = MAP_DATA.fuegos.map(function (fg) {
        var occId = assignments.usedFuegos[fg.id];
        var occ = occId ? assignments.byGroupId[occId] : null;
        var note = !occ
          ? "Libre"
          : (occ.groupId === item.groupId ? "Actual" : ("Intercambiar con #" + occ.num));
        return '<option value="' + fg.id + '"' + (item.fuego && item.fuego.id === fg.id ? " selected" : "") + ">" +
          escapeHtml("F" + fg.num + " (" + fg.row + ") — " + note) +
          "</option>";
      }).join("");
      fuegoFieldHtml =
        '<label class="sheet-group-field">' +
          '<span class="sheet-group-field-label">Puesto de fuego (' + escapeHtml(formatDist(item.dist)) + ')</span>' +
          '<select class="sheet-group-select" data-pmap-field="fuego"' + (canEdit ? "" : " disabled") + ">" + fuegoOptions + "</select>" +
        "</label>";
    } else {
      fuegoFieldHtml =
        '<div class="sheet-group-field">' +
          '<span class="sheet-group-field-label">Puesto de fuego</span>' +
          '<div class="sheet-group-readonly">Sin fuego asignado (zona sur)</div>' +
        "</div>";
    }

    wrap.innerHTML =
      '<label class="sheet-group-field">' +
        '<span class="sheet-group-field-label">Mesa en plano</span>' +
        '<select class="sheet-group-select" data-pmap-field="slot"' + (canEdit ? "" : " disabled") + ">" + slotOptions + "</select>" +
      "</label>" +
      fuegoFieldHtml;

    var slotSel = wrap.querySelector('[data-pmap-field="slot"]');
    if (slotSel) {
      slotSel.onchange = function () {
        assignGroupSlot(ctx.spreadsheetId, ctx.sheetTitle, item.groupId, slotSel.value, ctx.groups);
        if (ctx.onPlacementChange) ctx.onPlacementChange(item.groupId);
      };
    }
    var fuegoSel = wrap.querySelector('[data-pmap-field="fuego"]');
    if (fuegoSel) {
      fuegoSel.onchange = function () {
        assignGroupFuego(ctx.spreadsheetId, ctx.sheetTitle, item.groupId, fuegoSel.value, ctx.groups);
        if (ctx.onPlacementChange) ctx.onPlacementChange(item.groupId);
      };
    }
  }

  global.PaellasMap = {
    DATA: MAP_DATA,
    computeAssignments: function (groups, spreadsheetId, sheetTitle) {
      return computeAssignments(groups, storageKeyForSheet(spreadsheetId, sheetTitle));
    },
    render: render,
    packFireGroupsNearFires: packFireGroupsNearFires,
    syncGroupPopupPlacement: syncGroupPopupPlacement
  };
})(window);
