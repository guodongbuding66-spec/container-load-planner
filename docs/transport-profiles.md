# 航空柜和海运特种柜的计算口径

## 航空柜

尺寸与重量取自 [Lufthansa Cargo 设备手册](https://www.lufthansa-cargo.com/documents/20184/30686704/Brochure_Pallets_Containers_and_Fleet.pdf/a5c3427b-50c7-65c4-7bcf-7a934aa5624b) 的 AKE、AKH、AKW、AMP、AVA、YKE 条目。装载坐标从门向内看，长为进深，宽为门面横向，底板为高度零点。进深取上下两处较小值。外壳与结构细节用于识别，门洞尺寸参与进货检查。实际允许重量还取决于设备铭牌、航司及舱位。

| 柜型 | 底宽 / 顶宽 | 净深 × 净高 mm | 门宽 × 门高 mm | 毛重 − 自重 kg |
| --- | --- | --- | --- | --- |
| AKE | 1420 / 1950 | 1390 × 1570 | 1410 × 1500 | 1588 − 84 |
| AVA | 1420 / 1950 | 1390 × 1570 | 1410 × 1500 | 1588 − 102 |
| YKE 展开 | 1420 / 1950 | 1390 × 1570 | 1410 × 1500 | 1588 − 96 |
| AKH | 1420 / 2390 | 1390 × 1090 | 1420 × 1040 | 1588 − 84 |
| AKW | 1420 / 2390 | 1400 × 1090 | 1420 × 1040 | 1588 − 96 |
| AMP | 3040 / 3040 | 2310 × 1540 | 2890 × 1490 | 6804 − 292 |

手册未列内斜面折点。未实测时，模型用 495 mm 作示意，源于[公开的 LD3 外形图 B1](https://data.ntsb.gov/Docket/Document/docBLOB?FileExtension=pdf&FileName=ULD+Report-Attachment+Four-Master.pdf&ID=1161433#page=16) 的同类外形参考。该值没有用于放宽任一柜型的可装范围。双侧切角外廓另参考 [DoKaSch AKH](https://dokasch.com/en/akh-ld3-45w/)。框架厚度、搭扣、门帘细节和底座厚度为示意。

1. 默认仅使用平底投影范围，整段侧翼均预留。空间库展示扣除预留区后的体积。
2. 从内底板量到斜面与垂直壁的交点，按毫米输入。双侧对称时采用同一高度。若两侧差异明显、存在凸起或非直斜面，保留默认预留并现场复核。
3. 实测后每侧最多按六段向外取整预留。直面模型和线框均更新。清空实测值可恢复默认。旧订单沿用原始尺寸，选择新版预设后重新计算。
4. 现场仍需核对底板、净深、门洞、载荷、重心及装机限制。单侧门位按底板居中近似。

## 海运

使用 Hapag-Lloyd 设备表格中的参考规格，同类设备可能有不同制造批次。开顶柜按有顶弓时的净高与尾门入货核算。超高试算取顶口投影，4000 mm 只代表试算上限。框架柜按最小净宽计算，实物底板宽度单列。顶部吊装路线、局部承载、系固和超限许可须另核。

- [20OT](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/20-open-top.html) · [40OT](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/40-open-top.html) · [40OTH](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/40-open-top-high-cube.html)
- [20HT](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/20-hardtop.html) · [40HT](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/40-hardtop.html) · [40HTH](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/40-hardtop-high-cube.html)
- [20FR](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/20-flatrack.html) · [40FR 高框架](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/40-flatrack-high-cube.html) · [45HQ](https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/45-standard-high-cube.html)
