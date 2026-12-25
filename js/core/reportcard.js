// Report card: the same card the parent portal shows (taken from it), filled from the register engine.
// Generated from the portal pages; the look lives in css/components/reportcard.css (screen) and css/print/*.css (print).
(function(){
  "use strict";
  const TPL = {"term": "\n\n<div class=\"glowing-card\">\n<div class=\"sheet-inner\">\n<!-- HEADER SECTION -->\n<header>\n<div class=\"header-top\">\n<div class=\"header-logo-box\">\n<img alt=\"\" onerror=\"this.style.display='none';this.parentElement.textContent='LOGO'\" src=\"assets/logo.png\" style=\"max-width:100%;max-height:100%;object-fit:contain;display:block\"/>\n</div>\n<div class=\"school-title-block\">\n<h1 class=\"school-name\" data-fill=\"school-name\">ECOLE LA FONTAINE</h1>\n<div class=\"school-motto\" data-fill=\"school-motto\">'WE EXCEL'</div>\n<div class=\"school-location\" data-fill=\"school-location\">Rubavu, Rwanda</div>\n</div>\n</div>\n<div class=\"crimson-rule\"></div>\n<div class=\"report-main-title\" data-fill=\"main-title\">\n<span data-lang=\"en\">END OF TERM REPORT CARD</span>\n<span data-lang=\"fr\" hidden=\"\">BULLETIN DE FIN DE TRIMESTRE</span>\n<span data-lang=\"rw\" hidden=\"\">INDANGAMANOTA Y'IGIHEMBWE</span>\n</div>\n<div class=\"crimson-rule\"></div>\n<div class=\"report-term-subtitle\" data-fill=\"term-subtitle\">\n<span data-lang=\"en\">First Term - 2026-2027</span>\n<span data-lang=\"fr\" hidden=\"\">Premier trimestre - 2026-2027</span>\n<span data-lang=\"rw\" hidden=\"\">Igihembwe cya mbere - 2026-2027</span>\n</div>\n</header>\n<!-- STUDENT INFO BOX -->\n<section class=\"student-box\">\n<table class=\"student-table\">\n<colgroup>\n<col style=\"width: 50%;\"/>\n<col style=\"width: 50%;\"/>\n</colgroup>\n<tbody>\n<tr>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">GRADE:</span>\n<span data-lang=\"fr\" hidden=\"\">NIVEAU :</span>\n<span data-lang=\"rw\" hidden=\"\">ICYICIRO:</span>\n</span>\n<span class=\"field-value\" data-fill=\"grade-level\">PRIMARY 5</span>\n</td>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">STUDENT NAME:</span>\n<span data-lang=\"fr\" hidden=\"\">NOM DE L'ÉLÈVE :</span>\n<span data-lang=\"rw\" hidden=\"\">AMAZINA Y'UMUNYESHURI:</span>\n</span>\n<span class=\"field-value\" data-fill=\"student-name\">NIYIGENA\n                                                    ESTHER</span>\n</td>\n</tr>\n<tr>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">STUDENT CODE:</span>\n<span data-lang=\"fr\" hidden=\"\">CODE ÉLÈVE :</span>\n<span data-lang=\"rw\" hidden=\"\">NIMERO Y'UMUNYESHURI:</span>\n</span>\n<span class=\"field-value\" data-fill=\"student-code\">STU-2026-0223</span>\n</td>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">CLASS:</span>\n<span data-lang=\"fr\" hidden=\"\">CLASSE :</span>\n<span data-lang=\"rw\" hidden=\"\">ISHURI:</span>\n</span>\n<span class=\"field-value\" data-fill=\"class-name\">PRIMARY 5</span>\n</td>\n</tr>\n</tbody>\n</table>\n</section>\n<!-- PERFORMANCE TABLE -->\n<section class=\"perf-wrapper\">\n<div class=\"perf-banner\">\n<span data-lang=\"en\">ACADEMIC PERFORMANCE</span>\n<span data-lang=\"fr\" hidden=\"\">PERFORMANCES ACADÉMIQUES</span>\n<span data-lang=\"rw\" hidden=\"\">UMUSARURO W'AMASOMO</span>\n</div>\n<table class=\"perf-table\">\n<colgroup>\n<col style=\"width: 21.5%;\"/>\n<col style=\"width: 9.2%;\"/>\n<col style=\"width: 9.2%;\"/>\n<col style=\"width: 9.6%;\"/>\n<col style=\"width: 9.2%;\"/>\n<col style=\"width: 9.2%;\"/>\n<col style=\"width: 9.6%;\"/>\n<col style=\"width: 11.5%;\"/>\n<col style=\"width: 11.0%;\"/>\n</colgroup>\n<thead>\n<tr>\n<th class=\"th-crimson\" rowspan=\"2\">\n<span data-lang=\"en\">SUBJECTS</span>\n<span data-lang=\"fr\" hidden=\"\">MATIÈRES</span>\n<span data-lang=\"rw\" hidden=\"\">AMASOMO</span>\n</th>\n<th class=\"th-cream-group\" colspan=\"3\">\n<span data-lang=\"en\">MAXIMA</span>\n<span data-lang=\"fr\" hidden=\"\">MAXIMA</span>\n<span data-lang=\"rw\" hidden=\"\">MAXIMA</span>\n</th>\n<th class=\"th-cream-group\" colspan=\"3\" data-fill=\"term-header\">\n<span data-lang=\"en\">TERM 1</span>\n<span data-lang=\"fr\" hidden=\"\">TRIMESTRE 1</span>\n<span data-lang=\"rw\" hidden=\"\">IGIHEMBWE 1</span>\n</th>\n<th class=\"th-crimson\" rowspan=\"2\">%</th>\n<th class=\"th-crimson\" rowspan=\"2\">\n<span data-lang=\"en\">GRADE</span>\n<span data-lang=\"fr\" hidden=\"\">NOTE</span>\n<span data-lang=\"rw\" hidden=\"\">URWEGO</span>\n</th>\n</tr>\n<tr>\n<th class=\"th-cream-sub\">\n<span data-lang=\"en\">Test</span>\n<span data-lang=\"fr\" hidden=\"\">Test</span>\n<span data-lang=\"rw\" hidden=\"\">Igerageza</span>\n</th>\n<th class=\"th-cream-sub\">\n<span data-lang=\"en\">Exam</span>\n<span data-lang=\"fr\" hidden=\"\">Examen</span>\n<span data-lang=\"rw\" hidden=\"\">Ikizamini</span>\n</th>\n<th class=\"th-cream-sub\">\n<span data-lang=\"en\">Total</span>\n<span data-lang=\"fr\" hidden=\"\">Total</span>\n<span data-lang=\"rw\" hidden=\"\">Igiteranyo</span>\n</th>\n<th class=\"th-cream-sub\">\n<span data-lang=\"en\">Test</span>\n<span data-lang=\"fr\" hidden=\"\">Test</span>\n<span data-lang=\"rw\" hidden=\"\">Igerageza</span>\n</th>\n<th class=\"th-cream-sub\">\n<span data-lang=\"en\">Exam</span>\n<span data-lang=\"fr\" hidden=\"\">Examen</span>\n<span data-lang=\"rw\" hidden=\"\">Ikizamini</span>\n</th>\n<th class=\"th-cream-sub\">\n<span data-lang=\"en\">Total</span>\n<span data-lang=\"fr\" hidden=\"\">Total</span>\n<span data-lang=\"rw\" hidden=\"\">Igiteranyo</span>\n</th>\n</tr>\n</thead>\n<tbody id=\"subject-rows\">\n<!-- rows injected by renderReport() -->\n</tbody>\n</table>\n</section>\n<!-- SUMMARY PILL (6 ITEMS) -->\n<section class=\"summary-pill\">\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">TOTAL TEST</span>\n<span data-lang=\"fr\" hidden=\"\">TOTAL TEST</span>\n<span data-lang=\"rw\" hidden=\"\">IGERAGEZA RYOSE</span>\n</span>\n<span class=\"summary-val\" data-fill=\"total-test\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">TOTAL EXAM</span>\n<span data-lang=\"fr\" hidden=\"\">TOTAL EXAMEN</span>\n<span data-lang=\"rw\" hidden=\"\">IKIZAMINI CYOSE</span>\n</span>\n<span class=\"summary-val\" data-fill=\"total-exam\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">TOTAL SCORE</span>\n<span data-lang=\"fr\" hidden=\"\">TOTAL GÉNÉRAL</span>\n<span data-lang=\"rw\" hidden=\"\">IGITERANYO</span>\n</span>\n<span class=\"summary-val\" data-fill=\"total-score\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">AVERAGE</span>\n<span data-lang=\"fr\" hidden=\"\">MOYENNE</span>\n<span data-lang=\"rw\" hidden=\"\">IMPUZANDENGO</span>\n</span>\n<span class=\"summary-val\" data-fill=\"average\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">GRADE</span>\n<span data-lang=\"fr\" hidden=\"\">NOTE</span>\n<span data-lang=\"rw\" hidden=\"\">URWEGO</span>\n</span>\n<span class=\"summary-val\" data-fill=\"grade-summary\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">RANK</span>\n<span data-lang=\"fr\" hidden=\"\">RANG</span>\n<span data-lang=\"rw\" hidden=\"\">UMWANYA</span>\n</span>\n<span class=\"summary-val\" data-fill=\"rank\">—</span>\n</div>\n</section>\n<!-- GRADING SCALE -->\n<section class=\"grading-box\">\n<div class=\"grading-header\">\n<span data-lang=\"en\">GRADING SCALE</span>\n<span data-lang=\"fr\" hidden=\"\">BARÈME</span>\n<span data-lang=\"rw\" hidden=\"\">URWEGO RW'AMANOTA</span>\n</div>\n<div class=\"grading-grid\">\n<div class=\"grade-cell\">90-100<br/>A+</div>\n<div class=\"grade-cell\">80-89<br/>A</div>\n<div class=\"grade-cell\">75-79<br/>B</div>\n<div class=\"grade-cell\">70-74<br/>C</div>\n<div class=\"grade-cell\">60-69<br/>D</div>\n<div class=\"grade-cell\">50-59<br/>S</div>\n<div class=\"grade-cell\">00-49<br/>F</div>\n</div>\n</section>\n<!-- SIGNATURES & QR -->\n<section class=\"auth-row\">\n<div class=\"sig-box\">\n<div class=\"sig-title\">\n<span data-lang=\"en\">PARENT/GUARDIAN SIGNATURE</span>\n<span data-lang=\"fr\" hidden=\"\">SIGNATURE DU PARENT/TUTEUR</span>\n<span data-lang=\"rw\" hidden=\"\">UMUKONO W'UMUBYEYI/UMURERWA</span>\n</div>\n<div class=\"sig-line-wrap\">\n<div class=\"sig-line\"></div>\n<div class=\"sig-name\"> </div>\n</div>\n</div>\n<div class=\"sig-box\">\n<div class=\"sig-title\">\n<span data-lang=\"en\">THE SCHOOL HEADTEACHER</span>\n<span data-lang=\"fr\" hidden=\"\">LE DIRECTEUR DE L'ÉCOLE</span>\n<span data-lang=\"rw\" hidden=\"\">UMUYOBOZI W'ISHURI</span>\n</div>\n<div class=\"sig-line-wrap\">\n<div class=\"sig-line\"></div>\n<div class=\"sig-name\" data-fill=\"headmaster\">UWAYO GANZA Eugene</div>\n</div>\n</div>\n<div class=\"qr-card\" contenteditable=\"false\">\n<div id=\"qr-container\" class=\"qr-svg\" aria-label=\"Report verification QR code\"></div>\n<div class=\"qr-badge\">\n<svg fill=\"#ffffff\" height=\"14\" viewbox=\"0 0 24 24\" width=\"14\">\n<path d=\"M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z\"></path>\n</svg>\n<span>\n<span data-lang=\"en\">Verify this<br/>Report Card</span>\n<span data-lang=\"fr\" hidden=\"\">Vérifier ce<br/>bulletin</span>\n<span data-lang=\"rw\" hidden=\"\">Emeza iyi<br/>ndangamanota</span>\n</span>\n</div>\n</div>\n</section>\n<!-- ATTESTATION / DONE AT -->\n<div>\n<div class=\"attestation-line\"></div>\n<div class=\"attestation-text\" data-fill=\"attestation\">\n<span data-lang=\"en\">Done at ECOLE LA FONTAINE, on <span data-fill=\"attestation-date\">22 Nov 2026</span></span>\n<span data-lang=\"fr\" hidden=\"\">Fait à ECOLE LA FONTAINE, le <span data-fill=\"attestation-date-fr\">22 Nov 2026</span></span>\n<span data-lang=\"rw\" hidden=\"\">Byakorewe i ECOLE LA FONTAINE, ku <span data-fill=\"attestation-date-rw\">22 Nov 2026</span></span>\n<br/>\n<span data-fill=\"attestation-name\">UWAYO GANZA Eugene</span><br/>\n<span data-lang=\"en\">THE SCHOOL HEADTEACHER</span>\n<span data-lang=\"fr\" hidden=\"\">LE DIRECTEUR DE L'ÉCOLE</span>\n<span data-lang=\"rw\" hidden=\"\">UMUYOBOZI W'ISHURI</span>\n</div>\n</div>\n</div>\n</div> \n<div class=\"outside-footer\">\n<div class=\"footer-motto\">At ECOLE LA FONTAINE, We Excel</div>\n<div class=\"footer-contacts\">\n<span><i class=\"fa-solid fa-location-dot\"></i> Rubavu-Rugerero</span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-phone\"></i> +250788534320</span>\n<span class=\"separator\">|</span>\n<span>\n<i class=\"fa-brands fa-facebook\"></i>\n<i class=\"fa-brands fa-youtube\"></i>\n<i class=\"fa-brands fa-tiktok\"></i>\n<i class=\"fa-brands fa-instagram\"></i>\n<i class=\"fa-brands fa-x-twitter\"></i>\n                                @ecoleslafontaine\n                            </span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-envelope\"></i> ecoleslafontaine@gmail.com</span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-globe\"></i> ecoleslafontaine.com</span>\n</div>\n</div>\n\n            ", "midterm": "\n\n<div class=\"glowing-card\">\n<div class=\"sheet-inner\">\n<!-- HEADER SECTION -->\n<header>\n<div class=\"header-top\">\n<div class=\"header-logo-box\">\n<img alt=\"\" onerror=\"this.style.display='none';this.parentElement.textContent='LOGO'\" src=\"assets/logo.png\" style=\"max-width:100%;max-height:100%;object-fit:contain;display:block\"/>\n</div>\n<div class=\"school-title-block\">\n<h1 class=\"school-name\" data-fill=\"school-name\">ECOLE LA FONTAINE</h1>\n<div class=\"school-motto\" data-fill=\"school-motto\">'WE EXCEL'</div>\n<div class=\"school-location\" data-fill=\"school-location\">Rubavu, Rwanda</div>\n</div>\n</div>\n<div class=\"crimson-rule\"></div>\n<div class=\"report-main-title\" data-fill=\"main-title\">\n<span data-lang=\"en\">MIDTERM REPORT CARD</span>\n<span data-lang=\"fr\" hidden=\"\">BULLETIN DE MI-TRIMESTRE</span>\n<span data-lang=\"rw\" hidden=\"\">INDANGAMANOTA Y'INYURA-GIHEMBWE</span>\n</div>\n<div class=\"crimson-rule\"></div>\n<div class=\"report-term-subtitle\" data-fill=\"term-subtitle\">\n<span data-lang=\"en\">First Term - 2026-2027</span>\n<span data-lang=\"fr\" hidden=\"\">Premier trimestre - 2026-2027</span>\n<span data-lang=\"rw\" hidden=\"\">Igihembwe cya mbere - 2026-2027</span>\n</div>\n</header>\n<!-- STUDENT INFO BOX -->\n<section class=\"student-box\">\n<table class=\"student-table\">\n<colgroup>\n<col style=\"width: 50%;\"/>\n<col style=\"width: 50%;\"/>\n</colgroup>\n<tbody>\n<tr>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">GRADE:</span>\n<span data-lang=\"fr\" hidden=\"\">NIVEAU :</span>\n<span data-lang=\"rw\" hidden=\"\">ICYICIRO:</span>\n</span>\n<span class=\"field-value\" data-fill=\"grade-level\">PRIMARY 5</span>\n</td>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">STUDENT NAME:</span>\n<span data-lang=\"fr\" hidden=\"\">NOM DE L'ÉLÈVE :</span>\n<span data-lang=\"rw\" hidden=\"\">AMAZINA Y'UMUNYESHURI:</span>\n</span>\n<span class=\"field-value\" data-fill=\"student-name\">NIYIGENA\n                                                    ESTHER</span>\n</td>\n</tr>\n<tr>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">STUDENT CODE:</span>\n<span data-lang=\"fr\" hidden=\"\">CODE ÉLÈVE :</span>\n<span data-lang=\"rw\" hidden=\"\">NIMERO Y'UMUNYESHURI:</span>\n</span>\n<span class=\"field-value\" data-fill=\"student-code\">STU-2026-0223</span>\n</td>\n<td>\n<span class=\"field-label\">\n<span data-lang=\"en\">CLASS:</span>\n<span data-lang=\"fr\" hidden=\"\">CLASSE :</span>\n<span data-lang=\"rw\" hidden=\"\">ISHURI:</span>\n</span>\n<span class=\"field-value\" data-fill=\"class-name\">PRIMARY 5</span>\n</td>\n</tr>\n</tbody>\n</table>\n</section>\n<!-- PERFORMANCE TABLE -->\n<section class=\"perf-wrapper\">\n<div class=\"perf-banner\">\n<span data-lang=\"en\">ACADEMIC PERFORMANCE</span>\n<span data-lang=\"fr\" hidden=\"\">PERFORMANCES ACADÉMIQUES</span>\n<span data-lang=\"rw\" hidden=\"\">UMUSARURO W'AMASOMO</span>\n</div>\n<table class=\"perf-table\">\n<colgroup>\n<col style=\"width: 40%;\"/>\n<col style=\"width: 15%;\"/>\n<col style=\"width: 15%;\"/>\n<col style=\"width: 15%;\"/>\n<col style=\"width: 15%;\"/>\n</colgroup>\n<thead>\n<tr>\n<th class=\"th-crimson\">\n<span data-lang=\"en\">SUBJECTS</span>\n<span data-lang=\"fr\" hidden=\"\">MATIÈRES</span>\n<span data-lang=\"rw\" hidden=\"\">AMASOMO</span>\n</th>\n<th class=\"th-cream-group\">\n<span data-lang=\"en\">MAXIMA</span>\n<span data-lang=\"fr\" hidden=\"\">MAXIMA</span>\n<span data-lang=\"rw\" hidden=\"\">MAXIMA</span>\n</th>\n<th class=\"th-cream-group\">\n<span data-lang=\"en\">MARKS OBTAINED</span>\n<span data-lang=\"fr\" hidden=\"\">POINTS OBTENUS</span>\n<span data-lang=\"rw\" hidden=\"\">AMANOTA YABONETSE</span>\n</th>\n<th class=\"th-crimson\">%</th>\n<th class=\"th-crimson\">\n<span data-lang=\"en\">GRADE</span>\n<span data-lang=\"fr\" hidden=\"\">NOTE</span>\n<span data-lang=\"rw\" hidden=\"\">URWEGO</span>\n</th>\n</tr>\n</thead>\n<tbody id=\"subject-rows\">\n</tbody>\n</table>\n</section>\n<!-- SUMMARY PILL (4 ITEMS) -->\n<section class=\"summary-pill\" style=\"grid-template-columns:repeat(4,1fr)\">\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">TOTAL SCORE</span>\n<span data-lang=\"fr\" hidden=\"\">TOTAL GÉNÉRAL</span>\n<span data-lang=\"rw\" hidden=\"\">IGITERANYO</span>\n</span>\n<span class=\"summary-val\" data-fill=\"total-score\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">AVERAGE</span>\n<span data-lang=\"fr\" hidden=\"\">MOYENNE</span>\n<span data-lang=\"rw\" hidden=\"\">IMPUZANDENGO</span>\n</span>\n<span class=\"summary-val\" data-fill=\"average\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">GRADE</span>\n<span data-lang=\"fr\" hidden=\"\">NOTE</span>\n<span data-lang=\"rw\" hidden=\"\">URWEGO</span>\n</span>\n<span class=\"summary-val\" data-fill=\"grade-summary\">—</span>\n</div>\n<div class=\"summary-col\">\n<span class=\"summary-label\">\n<span data-lang=\"en\">RANK</span>\n<span data-lang=\"fr\" hidden=\"\">RANG</span>\n<span data-lang=\"rw\" hidden=\"\">UMWANYA</span>\n</span>\n<span class=\"summary-val\" data-fill=\"rank\">—</span>\n</div>\n</section>\n<!-- GRADING SCALE -->\n<section class=\"grading-box\">\n<div class=\"grading-header\">\n<span data-lang=\"en\">GRADING SCALE</span>\n<span data-lang=\"fr\" hidden=\"\">BARÈME</span>\n<span data-lang=\"rw\" hidden=\"\">URWEGO RW'AMANOTA</span>\n</div>\n<div class=\"grading-grid\">\n<div class=\"grade-cell\">90-100<br/>A+</div>\n<div class=\"grade-cell\">80-89<br/>A</div>\n<div class=\"grade-cell\">75-79<br/>B</div>\n<div class=\"grade-cell\">70-74<br/>C</div>\n<div class=\"grade-cell\">60-69<br/>D</div>\n<div class=\"grade-cell\">50-59<br/>S</div>\n<div class=\"grade-cell\">00-49<br/>F</div>\n</div>\n</section>\n<!-- SIGNATURES & QR -->\n<section class=\"auth-row\">\n<div class=\"sig-box\">\n<div class=\"sig-title\">\n<span data-lang=\"en\">PARENT/GUARDIAN SIGNATURE</span>\n<span data-lang=\"fr\" hidden=\"\">SIGNATURE DU PARENT/TUTEUR</span>\n<span data-lang=\"rw\" hidden=\"\">UMUKONO W'UMUBYEYI/UMURERWA</span>\n</div>\n<div class=\"sig-line-wrap\">\n<div class=\"sig-line\"></div>\n<div class=\"sig-name\"> </div>\n</div>\n</div>\n<div class=\"sig-box\">\n<div class=\"sig-title\">\n<span data-lang=\"en\">THE SCHOOL HEADTEACHER</span>\n<span data-lang=\"fr\" hidden=\"\">LE DIRECTEUR DE L'ÉCOLE</span>\n<span data-lang=\"rw\" hidden=\"\">UMUYOBOZI W'ISHURI</span>\n</div>\n<div class=\"sig-line-wrap\">\n<div class=\"sig-line\"></div>\n<div class=\"sig-name\" data-fill=\"headmaster\">UWAYO GANZA Eugene</div>\n</div>\n</div>\n<div class=\"qr-card\" contenteditable=\"false\">\n<div id=\"qr-container\" class=\"qr-svg\" aria-label=\"Report verification QR code\"></div>\n<div class=\"qr-badge\">\n<svg fill=\"#ffffff\" height=\"14\" viewbox=\"0 0 24 24\" width=\"14\">\n<path d=\"M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z\"></path>\n</svg>\n<span>\n<span data-lang=\"en\">Verify this<br/>Report Card</span>\n<span data-lang=\"fr\" hidden=\"\">Vérifier ce<br/>bulletin</span>\n<span data-lang=\"rw\" hidden=\"\">Emeza iyi<br/>ndangamanota</span>\n</span>\n</div>\n</div>\n</section>\n<!-- ATTESTATION / DONE AT -->\n<div>\n<div class=\"attestation-line\"></div>\n<div class=\"attestation-text\" data-fill=\"attestation\">\n<span data-lang=\"en\">Done at ECOLE LA FONTAINE, on <span data-fill=\"attestation-date\">22 Nov 2026</span></span>\n<span data-lang=\"fr\" hidden=\"\">Fait à ECOLE LA FONTAINE, le <span data-fill=\"attestation-date-fr\">22 Nov 2026</span></span>\n<span data-lang=\"rw\" hidden=\"\">Byakorewe i ECOLE LA FONTAINE, ku <span data-fill=\"attestation-date-rw\">22 Nov 2026</span></span>\n<br/>\n<span data-fill=\"attestation-name\">UWAYO GANZA Eugene</span><br/>\n<span data-lang=\"en\">THE SCHOOL HEADTEACHER</span>\n<span data-lang=\"fr\" hidden=\"\">LE DIRECTEUR DE L'ÉCOLE</span>\n<span data-lang=\"rw\" hidden=\"\">UMUYOBOZI W'ISHURI</span>\n</div>\n</div>\n</div>\n</div> \n<div class=\"outside-footer\">\n<div class=\"footer-motto\">At ECOLE LA FONTAINE, We Excel</div>\n<div class=\"footer-contacts\">\n<span><i class=\"fa-solid fa-location-dot\"></i> Rubavu-Rugerero</span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-phone\"></i> +250788534320</span>\n<span class=\"separator\">|</span>\n<span>\n<i class=\"fa-brands fa-facebook\"></i>\n<i class=\"fa-brands fa-youtube\"></i>\n<i class=\"fa-brands fa-tiktok\"></i>\n<i class=\"fa-brands fa-instagram\"></i>\n<i class=\"fa-brands fa-x-twitter\"></i>\n                                @ecoleslafontaine\n                            </span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-envelope\"></i> ecoleslafontaine@gmail.com</span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-globe\"></i> ecoleslafontaine.com</span>\n</div>\n</div>\n\n            ", "annual": "<div class=\"glowing-card\">\n<div class=\"sheet-inner\">\n<!-- HEADER SECTION -->\n<header>\n<div class=\"header-top\">\n<div class=\"header-logo-box\"><img alt=\"ECOLE LA FONTAINE logo\" onerror=\"this.style.display='none';this.parentElement.textContent='ECOLE LA FONTAINE'\" src=\"assets/logo.png\" style=\"max-width:100%;max-height:100%;object-fit:contain;display:block\"/></div>\n<div class=\"school-title-block\">\n<h1 class=\"school-name\" data-fill=\"school-name\">ECOLE LA FONTAINE</h1>\n<div class=\"school-motto\" data-fill=\"school-motto\">'WE EXCEL'</div>\n<div class=\"school-location\" data-fill=\"school-location\">Rubavu, Rwanda</div>\n</div>\n</div>\n<div class=\"crimson-rule\"></div>\n<div class=\"report-main-title\" data-fill=\"annual-title\"><span data-lang=\"en\">END OF YEAR REPORT CARD</span><span data-lang=\"fr\" hidden=\"\">RAPPORT ANNUEL</span><span data-lang=\"rw\" hidden=\"\">RAPORO Y’UMWAKA</span></div>\n<div class=\"crimson-rule\"></div>\n<div class=\"report-term-subtitle\" data-fill=\"academic-year\"><span data-lang=\"en\">Academic Year: <span data-fill=\"year-value\">2026-2027</span></span><span data-lang=\"fr\" hidden=\"\">Année scolaire : <span data-fill=\"year-value-fr\">2026-2027</span></span><span data-lang=\"rw\" hidden=\"\">Umwaka w’amashuri: <span data-fill=\"year-value-rw\">2026-2027</span></span></div>\n</header>\n<!-- STUDENT INFO BOX -->\n<section class=\"student-box\">\n<table class=\"student-table\">\n<colgroup>\n<col style=\"width: 50%;\"/>\n<col style=\"width: 50%;\"/>\n</colgroup>\n<tbody>\n<tr>\n<td><span class=\"field-label\"><span data-lang=\"en\">GRADE:</span><span data-lang=\"fr\" hidden=\"\">NIVEAU :</span><span data-lang=\"rw\" hidden=\"\">ICYICIRO:</span></span><span class=\"field-value\" data-fill=\"grade-level\">PRIMARY\n                                            5</span></td>\n<td><span class=\"field-label\"><span data-lang=\"en\">STUDENT NAME:</span><span data-lang=\"fr\" hidden=\"\">NOM DE L'ÉLÈVE :</span><span data-lang=\"rw\" hidden=\"\">AMAZINA Y'UMUNYESHURI:</span></span><span class=\"field-value\" data-fill=\"student-name\">NIYIGENA\n                                            ESTHER</span></td>\n</tr>\n<tr>\n<td><span class=\"field-label\"><span data-lang=\"en\">STUDENT CODE:</span><span data-lang=\"fr\" hidden=\"\">CODE ÉLÈVE :</span><span data-lang=\"rw\" hidden=\"\">NIMERO Y'UMUNYESHURI:</span></span><span class=\"field-value\" data-fill=\"student-code\">STU-2026-0223</span></td>\n<td><span class=\"field-label\"><span data-lang=\"en\">CLASS:</span><span data-lang=\"fr\" hidden=\"\">CLASSE :</span><span data-lang=\"rw\" hidden=\"\">ISHURI:</span></span><span class=\"field-value\" data-fill=\"class-name\">PRIMARY\n                                            5</span></td>\n</tr>\n</tbody>\n</table>\n</section>\n<!-- ANNUAL PERFORMANCE TABLE -->\n<section class=\"perf-wrapper\">\n<div class=\"perf-banner\"><span data-lang=\"en\">ANNUAL ACADEMIC PERFORMANCE</span><span data-lang=\"fr\" hidden=\"\">PERFORMANCES ACADÉMIQUES ANNUELLES</span><span data-lang=\"rw\" hidden=\"\">UMUSARURO W'AMASOMO W'UMWAKA</span></div>\n<table class=\"perf-table\">\n<colgroup>\n<col style=\"width: 13%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n<col style=\"width: 4.142857%;\"/>\n</colgroup>\n<thead>\n<tr>\n<th class=\"th-crimson\" rowspan=\"2\"><span data-lang=\"en\">SUBJECTS</span><span data-lang=\"fr\" hidden=\"\">MATIÈRES</span><span data-lang=\"rw\" hidden=\"\">AMASOMO</span></th>\n<th class=\"th-cream-group\" colspan=\"3\"><span data-lang=\"en\">MAXIMA</span><span data-lang=\"fr\" hidden=\"\">MAXIMA</span><span data-lang=\"rw\" hidden=\"\">MAXIMA</span></th>\n<th class=\"th-cream-group\" colspan=\"4\"><span data-lang=\"en\">TERM 1</span><span data-lang=\"fr\" hidden=\"\">TRIMESTRE 1</span><span data-lang=\"rw\" hidden=\"\">IGIHEMBWE 1</span></th>\n<th class=\"th-cream-group\" colspan=\"4\"><span data-lang=\"en\">TERM 2</span><span data-lang=\"fr\" hidden=\"\">TRIMESTRE 2</span><span data-lang=\"rw\" hidden=\"\">IGIHEMBWE 2</span></th>\n<th class=\"th-cream-group\" colspan=\"4\"><span data-lang=\"en\">TERM 3</span><span data-lang=\"fr\" hidden=\"\">TRIMESTRE 3</span><span data-lang=\"rw\" hidden=\"\">IGIHEMBWE 3</span></th>\n<th class=\"th-crimson\" colspan=\"5\"><span data-lang=\"en\">ANNUAL TOTAL</span><span data-lang=\"fr\" hidden=\"\">TOTAL ANNUEL</span><span data-lang=\"rw\" hidden=\"\">IGITERANYO CY'UMWAKA</span></th>\n<th class=\"th-crimson\" rowspan=\"2\"><br/><br/>(%)<span data-lang=\"en\">2ND</span><span data-lang=\"fr\" hidden=\"\">2E</span><span data-lang=\"rw\" hidden=\"\">ICYA 2</span><span data-lang=\"en\">SIT</span><span data-lang=\"fr\" hidden=\"\">SESSION</span><span data-lang=\"rw\" hidden=\"\">ISUZUMA</span></th>\n</tr>\n<tr>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Test</span><span data-lang=\"fr\" hidden=\"\">Test</span><span data-lang=\"rw\" hidden=\"\">Igerageza</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Exam</span><span data-lang=\"fr\" hidden=\"\">Examen</span><span data-lang=\"rw\" hidden=\"\">Ikizamini</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Total</span><span data-lang=\"fr\" hidden=\"\">Total</span><span data-lang=\"rw\" hidden=\"\">Igiteranyo</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Test</span><span data-lang=\"fr\" hidden=\"\">Test</span><span data-lang=\"rw\" hidden=\"\">Igerageza</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Exam</span><span data-lang=\"fr\" hidden=\"\">Examen</span><span data-lang=\"rw\" hidden=\"\">Ikizamini</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Total</span><span data-lang=\"fr\" hidden=\"\">Total</span><span data-lang=\"rw\" hidden=\"\">Igiteranyo</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Grade</span><span data-lang=\"fr\" hidden=\"\">Note</span><span data-lang=\"rw\" hidden=\"\">Urwego</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Test</span><span data-lang=\"fr\" hidden=\"\">Test</span><span data-lang=\"rw\" hidden=\"\">Igerageza</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Exam</span><span data-lang=\"fr\" hidden=\"\">Examen</span><span data-lang=\"rw\" hidden=\"\">Ikizamini</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Total</span><span data-lang=\"fr\" hidden=\"\">Total</span><span data-lang=\"rw\" hidden=\"\">Igiteranyo</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Grade</span><span data-lang=\"fr\" hidden=\"\">Note</span><span data-lang=\"rw\" hidden=\"\">Urwego</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Test</span><span data-lang=\"fr\" hidden=\"\">Test</span><span data-lang=\"rw\" hidden=\"\">Igerageza</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Exam</span><span data-lang=\"fr\" hidden=\"\">Examen</span><span data-lang=\"rw\" hidden=\"\">Ikizamini</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Total</span><span data-lang=\"fr\" hidden=\"\">Total</span><span data-lang=\"rw\" hidden=\"\">Igiteranyo</span></th>\n<th class=\"th-cream-sub\"><span data-lang=\"en\">Grade</span><span data-lang=\"fr\" hidden=\"\">Note</span><span data-lang=\"rw\" hidden=\"\">Urwego</span></th>\n<th class=\"th-crimson\"><span data-lang=\"en\">Test</span><span data-lang=\"fr\" hidden=\"\">Test</span><span data-lang=\"rw\" hidden=\"\">Igerageza</span></th>\n<th class=\"th-crimson\"><span data-lang=\"en\">Exam</span><span data-lang=\"fr\" hidden=\"\">Examen</span><span data-lang=\"rw\" hidden=\"\">Ikizamini</span></th>\n<th class=\"th-crimson\"><span data-lang=\"en\">Total</span><span data-lang=\"fr\" hidden=\"\">Total</span><span data-lang=\"rw\" hidden=\"\">Igiteranyo</span></th>\n<th class=\"th-crimson\"><span data-lang=\"en\">Perc</span><span data-lang=\"fr\" hidden=\"\">%</span><span data-lang=\"rw\" hidden=\"\">%</span></th>\n<th class=\"th-crimson\"><span data-lang=\"en\">Grade</span><span data-lang=\"fr\" hidden=\"\">Note</span><span data-lang=\"rw\" hidden=\"\">Urwego</span></th>\n</tr>\n</thead>\n<tbody id=\"annual-subject-rows\"></tbody>\n</table>\n</section>\n<!-- BOTTOM SECTION (Side by Side) -->\n<div class=\"bottom-section\" style=\"margin-top: 12px;\">\n<!-- Grading Scale -->\n<div class=\"grading-box\">\n<div class=\"grading-header\"><span data-lang=\"en\">GRADING SCALE</span><span data-lang=\"fr\" hidden=\"\">BARÈME</span><span data-lang=\"rw\" hidden=\"\">URWEGO RW’AMANOTA</span></div>\n<div class=\"grading-grid\">\n<div class=\"grade-cell\">90-100<br/>A+</div>\n<div class=\"grade-cell\">80-89<br/>A</div>\n<div class=\"grade-cell\">75-79<br/>B</div>\n<div class=\"grade-cell\">70-74<br/>C</div>\n<div class=\"grade-cell\">60-69<br/>D</div>\n<div class=\"grade-cell\">50-59<br/>S</div>\n<div class=\"grade-cell\">00-49<br/>F</div>\n</div>\n</div>\n<!-- First Decision -->\n<div class=\"decision-card first-decision-card\">\n<div class=\"decision-title\"><span data-lang=\"en\">FIRST DECISION</span><span data-lang=\"fr\" hidden=\"\">PREMIÈRE DÉCISION</span><span data-lang=\"rw\" hidden=\"\">ICYEMEZO CYA MBERE</span></div>\n<div class=\"decision-list\"><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Promoted</span><span data-lang=\"fr\" hidden=\"\">Admis</span><span data-lang=\"rw\" hidden=\"\">Yatsinze</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">2nd sitting</span><span data-lang=\"fr\" hidden=\"\">Deuxième session</span><span data-lang=\"rw\" hidden=\"\">Isuzuma rya kabiri</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Repeated</span><span data-lang=\"fr\" hidden=\"\">Redouble</span><span data-lang=\"rw\" hidden=\"\">Asibye</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Discontinued</span><span data-lang=\"fr\" hidden=\"\">Interrompu</span><span data-lang=\"rw\" hidden=\"\">Yahagaritswe</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Promoted elsewhere</span><span data-lang=\"fr\" hidden=\"\">Admis ailleurs</span><span data-lang=\"rw\" hidden=\"\">Yagiye ahandi atsindira</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Repeated elsewhere</span><span data-lang=\"fr\" hidden=\"\">Redouble ailleurs</span><span data-lang=\"rw\" hidden=\"\">Yagiye ahandi asibira</span></span></label></div>\n</div>\n<!-- Final Decision -->\n<div class=\"decision-card final-decision-card\">\n<div class=\"decision-title\"><span data-lang=\"en\">FINAL DECISION</span><span data-lang=\"fr\" hidden=\"\">DÉCISION FINALE</span><span data-lang=\"rw\" hidden=\"\">ICYEMEZO CYA NYUMA</span></div>\n<div class=\"decision-list\"><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Promoted</span><span data-lang=\"fr\" hidden=\"\">Admis</span><span data-lang=\"rw\" hidden=\"\">Yatsinze</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">2nd sitting</span><span data-lang=\"fr\" hidden=\"\">Deuxième session</span><span data-lang=\"rw\" hidden=\"\">Isuzuma rya kabiri</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Repeated</span><span data-lang=\"fr\" hidden=\"\">Redouble</span><span data-lang=\"rw\" hidden=\"\">Asibye</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Discontinued</span><span data-lang=\"fr\" hidden=\"\">Interrompu</span><span data-lang=\"rw\" hidden=\"\">Yahagaritswe</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Promoted elsewhere</span><span data-lang=\"fr\" hidden=\"\">Admis ailleurs</span><span data-lang=\"rw\" hidden=\"\">Yagiye ahandi atsindira</span></span></label><label class=\"decision-item\"><input type=\"checkbox\"/> <span><span data-lang=\"en\">Repeated elsewhere</span><span data-lang=\"fr\" hidden=\"\">Redouble ailleurs</span><span data-lang=\"rw\" hidden=\"\">Yagiye ahandi asibira</span></span></label></div>\n</div>\n<!-- Headteacher Signature -->\n<div class=\"sig-box\">\n<div class=\"sig-title\"><span data-lang=\"en\">THE SCHOOL HEADTEACHER</span><span data-lang=\"fr\" hidden=\"\">LE DIRECTEUR DE L'ÉCOLE</span><span data-lang=\"rw\" hidden=\"\">UMUYOBOZI W'ISHURI</span></div>\n<div class=\"sig-line-wrap\">\n<div class=\"sig-line\"></div>\n<div class=\"sig-name\" data-fill=\"headmaster\">UWAYO GANZA Eugene</div>\n</div>\n</div>\n<!-- QR Code -->\n<div class=\"qr-card\" style=\"flex: 0 0 80px;\">\n<div aria-label=\"Report verification QR code\" class=\"qr-svg\" id=\"qr-container\"></div>\n<div class=\"qr-badge\">\n<svg fill=\"#ffffff\" height=\"10\" viewbox=\"0 0 24 24\" width=\"10\">\n<path d=\"M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3zm-1.06 13.54L7.4 12l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41-5.64 5.66z\"></path>\n</svg>\n<span><br/><span data-lang=\"en\">Verify this</span><span data-lang=\"fr\" hidden=\"\">Vérifier ce</span><span data-lang=\"rw\" hidden=\"\">Emeza iyi</span><span data-lang=\"en\">Report Card</span><span data-lang=\"fr\" hidden=\"\">bulletin</span><span data-lang=\"rw\" hidden=\"\">ndangamanota</span></span>\n</div>\n</div>\n</div>\n<!-- ATTESTATION / DONE AT -->\n<div style=\"margin-top: 16px;\">\n<div class=\"attestation-line\"></div>\n<div class=\"attestation-text\"><span data-lang=\"en\">Done at ECOLE LA FONTAINE, on <span data-fill=\"attestation-date\">—</span></span><span data-lang=\"fr\" hidden=\"\">Fait à ECOLE LA FONTAINE, le <span data-fill=\"attestation-date-fr\">—</span></span><span data-lang=\"rw\" hidden=\"\">Byakorewe i ECOLE LA FONTAINE, ku <span data-fill=\"attestation-date-rw\">—</span></span><br/><span data-fill=\"attestation-name\">—</span><br/><span data-lang=\"en\">THE SCHOOL HEADTEACHER</span><span data-lang=\"fr\" hidden=\"\">LE DIRECTEUR DE L'ÉCOLE</span><span data-lang=\"rw\" hidden=\"\">UMUYOBOZI W'ISHURI</span></div>\n</div>\n</div>\n</div>\n<div class=\"outside-footer\">\n<div class=\"footer-motto\">At ECOLE LA FONTAINE, We Excel</div>\n<div class=\"footer-contacts\">\n<span><i class=\"fa-solid fa-location-dot\"></i> Rubavu-Rugerero</span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-phone\"></i> +250788534320</span>\n<span class=\"separator\">|</span>\n<span>\n<i class=\"fa-brands fa-facebook\"></i>\n<i class=\"fa-brands fa-youtube\"></i>\n<i class=\"fa-brands fa-tiktok\"></i>\n<i class=\"fa-brands fa-instagram\"></i>\n<i class=\"fa-brands fa-x-twitter\"></i>\n                        @ecoleslafontaine\n                    </span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-envelope\"></i> ecoleslafontaine@gmail.com</span>\n<span class=\"separator\">|</span>\n<span><i class=\"fa-solid fa-globe\"></i> ecoleslafontaine.com</span>\n</div>\n</div>"};
  const makeTerm = () => { function esc(value) {
                return String(value == null ? '' : value)
                    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
                    .replace(/'/g, '&#39;');
            }

            function gradeChip(grade) {
                var value = String(grade || '—').toUpperCase();
                var modifier = 'grade-chip--none';
                if (value === 'A+' || value === 'A') modifier = 'grade-chip--a';
                else if (value === 'B') modifier = 'grade-chip--b';
                else if (value === 'C' || value === 'D') modifier = 'grade-chip--c';
                else if (value === 'S') modifier = 'grade-chip--s';
                else if (value === 'F') modifier = 'grade-chip--f';
                return '<span class="grade-chip ' + modifier + '">' + esc(value) + '</span>';
            }

            function reportNumber(value) {
                if (value === null || value === undefined || value === '') return '—';
                var n = Number(value);
                return Number.isFinite(n) ? n.toFixed(1).replace(/\.0$/, '') : String(value);
            }

            function populateReportCanvas(data, ROOT_EL) {
                var student = data.student || {};
                var report = data.report || {};
                var summary = data.summary || {};
                var className = String(data.class_name || data.class || '').trim();
                var nursery = /nursery|cr[eè]che|creche|maternelle/i.test(className);
                var reportLang = nursery ? 'fr' : 'en';
                var root = ROOT_EL;
                if (!root) return;

                // Nursery report headings are always French; primary headings retain the English template.
                root.querySelectorAll('[data-lang]').forEach(function (node) {
                    node.hidden = node.getAttribute('data-lang') !== reportLang;
                });
                var fill = function (key, value) {
                    var node = root.querySelector('[data-fill="' + key + '"]');
                    if (node) node.textContent = value == null || value === '' ? '—' : String(value);
                };
                var term = String(data.term || '1');
                var year = String(data.academic_year || '');
                var termNames = { '1': ['First Term', 'Premier trimestre'], '2': ['Second Term', 'Deuxième trimestre'], '3': ['Third Term', 'Troisième trimestre'], 'annual': ['Annual', 'Annuel'] };
                var termHeaders = { '1': ['TERM 1', 'TRIMESTRE 1'], '2': ['TERM 2', 'TRIMESTRE 2'], '3': ['TERM 3', 'TRIMESTRE 3'], 'annual': ['ANNUAL', 'ANNUEL'] };
                var pair = termNames[term] || ['Term ' + term, 'Trimestre ' + term];
                var headerPair = termHeaders[term] || ['TERM ' + term, 'TRIMESTRE ' + term];
                fill('school-name', (data.school && data.school.name) || 'ECOLE LA FONTAINE');
                fill('school-motto', "'" + ((data.school && data.school.motto) || 'WE EXCEL') + "'");
                fill('school-location', (data.school && data.school.location) || 'Rubavu, Rwanda');
                fill('grade-level', className.toUpperCase());
                fill('student-name', student.name || student.full_name || '—');
                fill('student-code', student.student_code || student.code || '—');
                fill('class-name', className || '—');
                var subtitle = root.querySelector('[data-fill="term-subtitle"]');
                if (subtitle) subtitle.textContent = (reportLang === 'fr' ? pair[1] : pair[0]) + ' - ' + year;
                var termHeader = root.querySelector('[data-fill="term-header"]');
                if (termHeader) termHeader.textContent = reportLang === 'fr' ? headerPair[1] : headerPair[0];

                var NONCORE_RE = /^\s*(reading|creative\s*arts?|sports?|arts?\s*cr[eé]atifs?|lecture|education\s*physique)/i;
                var pick = function () { for (var i = 0; i < arguments.length; i++) if (arguments[i] != null && arguments[i] !== '') return arguments[i]; return null; };
                var subjects = (Array.isArray(report.subjects) ? report.subjects : []).map(function (x) {
                    var n = Object.assign({}, x);
                    n.test = pick(x.test, x.test_mark);
                    n.exam = pick(x.exam, x.exam_mark);
                    n.test_max = pick(x.test_max);
                    n.exam_max = pick(x.exam_max);
                    var tm = (n.test_max != null || n.exam_max != null) ? (Number(n.test_max) || 0) + (Number(n.exam_max) || 0) : null;
                    n.total_max = pick(x.total_max, x.max, tm);
                    var pc = pick(x.percent, x.percentage);
                    if (pc == null && x.mark != null && Number(n.total_max) > 0) pc = Number(x.mark) / Number(n.total_max) * 100;
                    n.percent = pc;
                    if (!x.group && !x.subject_group) n.group = NONCORE_RE.test(String(x.name || x.subject_name || '')) ? 'noncore' : 'core';
                    return n;
                });
                var sumOf = function (key) { var t = 0, c = 0; subjects.forEach(function (x) { if (x[key] != null && !isNaN(Number(x[key]))) { t += Number(x[key]); c++; } }); return c ? t : null; };
                summary = Object.assign({}, summary);
                if (summary.total_test == null) summary.total_test = sumOf('test');
                if (summary.total_exam == null) summary.total_exam = sumOf('exam');
                if (summary.max_test == null) summary.max_test = sumOf('test_max');
                if (summary.max_exam == null) summary.max_exam = sumOf('exam_max');
                var groups = { core: [], noncore: [] };
                subjects.forEach(function (subject) {
                    var group = String(subject.group || subject.subject_group || 'core').toLowerCase().replace(/[ _-]/g, '');
                    (group === 'noncore' || group === 'noncoresubject' || group === 'noncoregroup' ? groups.noncore : groups.core).push(subject);
                });
                function subjectRow(subject) {
                    var name = subject.name || subject.subject_name || '';
                    var length = String(name).length;
                    var fontSize = length > 34 ? '8px' : length > 27 ? '9px' : length > 21 ? '10px' : '';
                    var absent = !!subject.absent;
                    var mark = subject.mark;
                    var failed = subject.percent != null ? Number(subject.percent) < 50 : (mark != null && subject.total_max != null && Number(subject.total_max) > 0 && Number(mark) / Number(subject.total_max) < 0.5);
                    var cf = function (v, mx) { return v != null && v !== '' && Number(mx) > 0 && Number(v) / Number(mx) < 0.5; };
                    var value = function (v) { return v == null || v === '' ? '&mdash;' : reportNumber(v); };
                    var pct = subject.percent == null ? '&mdash;' : reportNumber(subject.percent) + '%';
                    return '<tr class="subject-row' + (absent ? ' absent' : '') + '">' +
                        '<td' + (fontSize ? ' style="font-size:' + fontSize + '"' : '') + '>' + esc(name) + (absent ? ' <em style="font-weight:400;color:#94a3b8">(' + (reportLang === 'fr' ? 'absent' : 'absent') + ')</em>' : '') + '</td>' +
                        '<td>' + value(subject.test_max) + '</td><td>' + value(subject.exam_max) + '</td><td>' + value(subject.total_max) + '</td>' +
                        '<td' + (cf(subject.test, subject.test_max) ? ' class="mark-fail"' : '') + '>' + value(subject.test) + '</td>' +
                        '<td' + (cf(subject.exam, subject.exam_max) ? ' class="mark-fail"' : '') + '>' + value(subject.exam) + '</td>' +
                        '<td' + (failed ? ' class="mark-fail"' : '') + '>' + value(mark) + '</td>' +
                        '<td' + (failed ? ' class="mark-fail"' : '') + '>' + pct + '</td><td>' + gradeChip(subject.grade || '—') + '</td></tr>';
                }
                var rows = '';
                if (groups.core.length) rows += '<tr class="section-row"><td colspan="9">' + (reportLang === 'fr' ? 'MATIÈRES PRINCIPALES' : 'CORE SUBJECTS') + '</td></tr>' + groups.core.map(subjectRow).join('');
                if (groups.noncore.length) rows += '<tr class="section-row"><td colspan="9">' + (reportLang === 'fr' ? 'MATIÈRES SECONDAIRES' : 'NON-CORE SUBJECTS') + '</td></tr>' + groups.noncore.map(subjectRow).join('');
                var tbody = root.querySelector('#subject-rows');
                if (tbody) tbody.innerHTML = rows;

                var show = function (value, maximum) { return value == null || maximum == null ? '—' : reportNumber(value) + ' / ' + reportNumber(maximum); };
                fill('total-test', show(summary.total_test, summary.max_test));
                fill('total-exam', show(summary.total_exam, summary.max_exam));
                fill('total-score', show(summary.total_marks, summary.max_marks));
                fill('average', summary.average == null ? '—' : reportNumber(summary.average) + '%');
                var grade = root.querySelector('[data-fill="grade-summary"]');
                if (grade) grade.innerHTML = gradeChip(summary.grade || '—');
                var rank = root.querySelector('[data-fill="rank"]');
                if (rank) rank.textContent = summary.rank_text ? summary.rank_text : summary.rank == null ? '—' : (reportLang === 'fr' ? summary.rank + 'e sur ' + (summary.class_size || data.class_size || '—') : summary.rank + ' of ' + (summary.class_size || data.class_size || '—'));
                fill('headmaster', data.headmaster || 'UWAYO GANZA Eugene');
                fill('attestation-name', data.headmaster || 'UWAYO GANZA Eugene');
                var published = data.published_at ? new Date(data.published_at) : null;
                var dateText = published && !isNaN(published.getTime()) ? published.toLocaleDateString(reportLang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
                fill('attestation-date', dateText); fill('attestation-date-fr', dateText); fill('attestation-date-rw', dateText);
            }

            
 return populateReportCanvas; };
  const makeMid = () => { function esc(value) {
                return String(value == null ? '' : value)
                    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
                    .replace(/'/g, '&#39;');
            }

            function gradeChip(grade) {
                var value = String(grade || '—').toUpperCase();
                var modifier = 'grade-chip--none';
                if (value === 'A+' || value === 'A') modifier = 'grade-chip--a';
                else if (value === 'B') modifier = 'grade-chip--b';
                else if (value === 'C' || value === 'D') modifier = 'grade-chip--c';
                else if (value === 'S') modifier = 'grade-chip--s';
                else if (value === 'F') modifier = 'grade-chip--f';
                return '<span class="grade-chip ' + modifier + '">' + esc(value) + '</span>';
            }

            function reportNumber(value) {
                if (value === null || value === undefined || value === '') return '—';
                var n = Number(value);
                return Number.isFinite(n) ? n.toFixed(1).replace(/\.0$/, '') : String(value);
            }

            function populateReportCanvas(data, ROOT_EL) {
                var student = data.student || {};
                var report = data.report || {};
                var summary = data.summary || {};
                var className = String(data.class_name || data.class || '').trim();
                var nursery = /nursery|cr[eè]che|creche|maternelle/i.test(className);
                var reportLang = nursery ? 'fr' : 'en';
                var root = ROOT_EL;
                if (!root) return;

                // Nursery report headings are always French; primary headings retain the English template.
                root.querySelectorAll('[data-lang]').forEach(function (node) {
                    node.hidden = node.getAttribute('data-lang') !== reportLang;
                });
                var fill = function (key, value) {
                    var node = root.querySelector('[data-fill="' + key + '"]');
                    if (node) node.textContent = value == null || value === '' ? '—' : String(value);
                };
                var term = String(data.term_number || String(data.term || 'mid1').replace(/^mid/, '') || '1');
                var year = String(data.academic_year || '');
                var termNames = { '1': ['First Term', 'Premier trimestre'], '2': ['Second Term', 'Deuxième trimestre'], '3': ['Third Term', 'Troisième trimestre'], 'annual': ['Annual', 'Annuel'] };
                var termHeaders = { '1': ['TERM 1', 'TRIMESTRE 1'], '2': ['TERM 2', 'TRIMESTRE 2'], '3': ['TERM 3', 'TRIMESTRE 3'], 'annual': ['ANNUAL', 'ANNUEL'] };
                var pair = termNames[term] || ['Term ' + term, 'Trimestre ' + term];
                var headerPair = termHeaders[term] || ['TERM ' + term, 'TRIMESTRE ' + term];
                fill('school-name', (data.school && data.school.name) || 'ECOLE LA FONTAINE');
                fill('school-motto', "'" + ((data.school && data.school.motto) || 'WE EXCEL') + "'");
                fill('school-location', (data.school && data.school.location) || 'Rubavu, Rwanda');
                fill('grade-level', className.toUpperCase());
                fill('student-name', student.name || student.full_name || '—');
                fill('student-code', student.student_code || student.code || '—');
                fill('class-name', className || '—');
                var subtitle = root.querySelector('[data-fill="term-subtitle"]');
                if (subtitle) subtitle.textContent = (reportLang === 'fr' ? pair[1] : pair[0]) + ' - ' + year;
                var termHeader = root.querySelector('[data-fill="term-header"]');
                if (termHeader) termHeader.textContent = reportLang === 'fr' ? headerPair[1] : headerPair[0];

                var NONCORE_RE = /^\s*(reading|creative\s*arts?|sports?|arts?\s*cr[eé]atifs?|lecture|education\s*physique)/i;
                var pick = function () { for (var i = 0; i < arguments.length; i++) if (arguments[i] != null && arguments[i] !== '') return arguments[i]; return null; };
                var NONCORE_RE = /^\s*(reading|creative\s*arts?|sports?|arts?\s*cr[eé]atifs?|lecture|education\s*physique)/i;
                var subjects = (Array.isArray(report.subjects) ? report.subjects : []).map(function (x) {
                    var n = Object.assign({}, x);
                    n.max = x.max != null ? x.max : (x.total_max != null ? x.total_max : null);
                    var pc = x.percentage != null ? x.percentage : x.percent;
                    if (pc == null && x.mark != null && Number(n.max) > 0) pc = Number(x.mark) / Number(n.max) * 100;
                    n.pct = pc;
                    return n;
                });
                var dash = '&mdash;';
                var rows = subjects.map(function (sj) {
                    var name = sj.name || sj.subject_name || '';
                    var len = String(name).length;
                    var fs = len > 34 ? '9px' : len > 27 ? '10px' : len > 21 ? '11px' : '';
                    var failed = sj.pct != null && Number(sj.pct) < 50;
                    var f = failed ? ' class="mark-fail"' : '';
                    return '<tr class="subject-row"><td' + (fs ? ' style="font-size:' + fs + '"' : '') + '>' + esc(name) + '</td>' +
                        '<td>' + (sj.max == null ? dash : reportNumber(sj.max)) + '</td>' +
                        '<td' + f + '>' + (sj.mark == null ? dash : reportNumber(sj.mark)) + '</td>' +
                        '<td' + f + '>' + (sj.pct == null ? dash : reportNumber(sj.pct) + '%') + '</td>' +
                        '<td>' + gradeChip(sj.grade || '—') + '</td></tr>';
                }).join('');
                var tbody = root.querySelector('#subject-rows');
                if (tbody) tbody.innerHTML = rows;

                var totalMarks = summary.total_marks, maxMarks = summary.max_marks;
                if (totalMarks == null || maxMarks == null) {
                    var tm = 0, mx = 0, any = false;
                    subjects.forEach(function (sj) { if (sj.mark != null) { tm += Number(sj.mark); any = true; } if (sj.max != null) mx += Number(sj.max); });
                    if (any) { totalMarks = totalMarks == null ? tm : totalMarks; maxMarks = maxMarks == null ? mx : maxMarks; }
                }
                fill('total-score', totalMarks == null || maxMarks == null ? '—' : reportNumber(totalMarks) + ' / ' + reportNumber(maxMarks));
                var avg = summary.average != null ? summary.average : (totalMarks != null && Number(maxMarks) > 0 ? Number(totalMarks) / Number(maxMarks) * 100 : null);
                fill('average', avg == null ? '—' : reportNumber(avg) + '%');
                var grade = root.querySelector('[data-fill="grade-summary"]');
                if (grade) grade.innerHTML = gradeChip(summary.grade || '—');
                var rank = root.querySelector('[data-fill="rank"]');
                var size = summary.class_size || data.class_size || '—';
                if (rank) rank.textContent = summary.rank_text ? summary.rank_text : summary.rank == null ? '—' : (reportLang === 'fr' ? summary.rank + (summary.rank === 1 ? 'er' : 'e') + ' sur ' + size : summary.rank + ' of ' + size);
                fill('headmaster', data.headmaster || 'UWAYO GANZA Eugene');
                fill('attestation-name', data.headmaster || 'UWAYO GANZA Eugene');
                var published = data.published_at ? new Date(data.published_at) : null;
                var dateText = published && !isNaN(published.getTime()) ? published.toLocaleDateString(reportLang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
                fill('attestation-date', dateText); fill('attestation-date-fr', dateText); fill('attestation-date-rw', dateText);
            }

            
 return populateReportCanvas; };
  const makeAnnual = () => { function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
                function num(v) { if (v === null || v === undefined || v === '') return '—'; var n = Number(v); return Number.isFinite(n) ? n.toFixed(1).replace(/\.0$/, '') : esc(v); }
                function get(obj, paths) { for (var i = 0; i < paths.length; i++) { var p = paths[i].split('.'), v = obj; for (var j = 0; j < p.length && v != null; j++)v = v[p[j]]; if (v !== undefined && v !== null && v !== '') return v; } return null; }
                function termObj(subject, n) { return get(subject, ['terms.' + n, 'terms.term' + n, 'term' + n, 'term_' + n, 't' + n]) || {}; }
                function termVal(subject, n, key) { var t = termObj(subject, n); return get(t, [key, key + '_marks', 'marks.' + key]) ?? get(subject, ['term' + n + '_' + key, 'term_' + n + '_' + key, 't' + n + '_' + key]); }
                function gradeChip(g) { var v = String(g || '—').toUpperCase(), c = 'grade-chip--none'; if (v === 'A+' || v === 'A') c = 'grade-chip--a'; else if (v === 'B') c = 'grade-chip--b'; else if (v === 'C' || v === 'D') c = 'grade-chip--c'; else if (v === 'S') c = 'grade-chip--s'; else if (v === 'F') c = 'grade-chip--f'; return '<span class="grade-chip ' + c + '">' + esc(v) + '</span>'; }
                function aggregate(subjects, paths) { var sum = 0, found = false; subjects.forEach(function (s) { var v = get(s, paths); if (v !== null && v !== undefined && v !== '') { sum += Number(v); found = true; } }); return found ? sum : null; }
                function fitAnnual() {
                    var pv = ROOT_EL; if (!pv) return;
                    var card = pv.querySelector('.glowing-card'), inner = pv.querySelector('.sheet-inner'); if (!card || !inner) return;
                    inner.style.zoom = '';
                    var avail = card.clientHeight, need = inner.scrollHeight;
                    if (avail > 0 && need > avail) inner.style.zoom = String(Math.max(0.5, (avail - 2) / need));
                }
                
                function populateAnnualCanvas(data, ROOT_EL) {
                    var root = ROOT_EL; if (!root) return; var year = '';
                    var student = data.student || {}, report = data.report || {}, summary = data.summary || {}, className = String(data.class_name || data.class || student.class_name || '').trim();
                    var nursery = /nursery|cr[eè]che|creche|maternelle/i.test(className), lang = nursery ? 'fr' : 'en';
                    root.dataset.reportLevel = nursery ? 'nursery' : 'primary';
                    root.querySelectorAll('[data-lang]').forEach(function (n) { n.hidden = n.getAttribute('data-lang') !== lang; });
                    var table = root.querySelector('.perf-table');
                    if (nursery) {
                        root.querySelectorAll('.first-decision-card').forEach(function (n) { n.remove(); });
                        if (table) { var cg = table.querySelector('colgroup'); if (cg && cg.lastElementChild) cg.lastElementChild.remove(); var h = table.querySelector('thead tr:first-child'); if (h && h.lastElementChild) h.lastElementChild.remove(); }
                    }
                    // Keep the table within 100% width: 13% for subjects, the remaining width shared equally.
                    if (table) { var group = table.querySelector('colgroup'), count = nursery ? 21 : 22; if (group) { group.innerHTML = ''; for (var ci = 0; ci < count; ci++) { var col = document.createElement('col'); col.style.width = ci === 0 ? '13%' : (87 / (count - 1)) + '%'; group.appendChild(col); } } }
                    function fill(k, v) { root.querySelectorAll('[data-fill="' + k + '"]').forEach(function (n) { n.textContent = v == null || v === '' ? '—' : String(v); }); }
                    fill('school-name', get(data, ['school.name']) || 'ECOLE LA FONTAINE'); fill('school-motto', "'" + (get(data, ['school.motto']) || 'WE EXCEL') + "'"); fill('school-location', get(data, ['school.location']) || 'Rubavu, Rwanda');
                    fill('grade-level', className.toUpperCase()); fill('student-name', student.name || student.full_name || '—'); fill('student-code', student.student_code || student.code || '—'); fill('class-name', className || '—'); fill('year-value', data.academic_year || year); fill('year-value-fr', data.academic_year || year); fill('year-value-rw', data.academic_year || year);
                    fill('headmaster', data.headmaster || 'UWAYO GANZA Eugene'); fill('attestation-name', data.headmaster || 'UWAYO GANZA Eugene');
                    var date = new Date(); var enDate = date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); var frDate = date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); fill('attestation-date', enDate); fill('attestation-date-fr', frDate); fill('attestation-date-rw', enDate);
                    var subjects = Array.isArray(report.subjects) ? report.subjects : [], core = [], noncore = [];
                    subjects.forEach(function (s) { var g = String(s.group || s.subject_group || 'core').toLowerCase().replace(/[ _-]/g, ''); (g.indexOf('noncore') >= 0 ? noncore : core).push(s); });
                    var rows = '', cols = nursery ? 21 : 22;
                    function td(v, cls) { return '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + (v == null || v === '' ? '—' : v) + '</td>'; }
                    function row(s) {
                        var name = s.name || s.subject_name || '', len = String(name).length, cls = len > 34 ? 'subject-name-long' : len > 24 ? 'subject-name-medium' : '';
                        var maxTest = get(s, ['test_max', 'max_test', 'maxima.test', 'max.test']), maxExam = get(s, ['exam_max', 'max_exam', 'maxima.exam', 'max.exam']), maxTotal = get(s, ['total_max', 'max_total', 'maxima.total', 'max.total']);
                        var cells = '<td class="' + cls + '">' + esc(name) + '</td>' + td(num(maxTest)) + td(num(maxExam)) + td(num(maxTotal));
                        for (var n = 1; n <= 3; n++) { cells += td(num(termVal(s, n, 'test'))) + td(num(termVal(s, n, 'exam'))) + td(num(termVal(s, n, 'total'))) + td(gradeChip(termVal(s, n, 'grade'))); }
                        var at = get(s, ['annual', 'annual_total', 'annual_totals']) || {};
                        var aTest = get(s, ['annual_test', 'annual_tot_test', 'annual.test', 'annual.total_test']) ?? get(at, ['test', 'tot_mg']);
                        var aExam = get(s, ['annual_exam', 'annual_tot_exam', 'annual.exam', 'annual.total_exam']) ?? get(at, ['exam', 'tot_ex']);
                        var aTotal = get(s, ['annual_total_marks', 'annual.total', 'annual.g_tot', 'mark']);
                        var aPct = get(s, ['annual_percent', 'annual_percentage', 'annual.percent', 'annual.percentage']);
                        if (aPct == null && aTotal != null && maxTotal != null && Number(maxTotal) > 0) aPct = (Number(aTotal) / Number(maxTotal)) * 100;
                        var aGrade = get(s, ['annual_grade', 'annual.grade', 'grade']);
                        cells += td(num(aTest)) + td(num(aExam)) + td(num(aTotal)) + td(aPct == null ? '—' : num(aPct) + '%') + td(gradeChip(aGrade));
                        if (!nursery) cells += td(num(get(s, ['second_sitting_percent', 'second_sitting', 'second_sitting_mark', 'second_sit_percent'])));
                        return '<tr class="subject-row">' + cells + '</tr>';
                    }
                    if (core.length) rows += '<tr class="section-row"><td colspan="' + cols + '">' + (nursery ? 'MATIÈRES PRINCIPALES' : 'CORE SUBJECTS') + '</td></tr>' + core.map(row).join('');
                    if (noncore.length) rows += '<tr class="section-row"><td colspan="' + cols + '">' + (nursery ? 'MATIÈRES SECONDAIRES' : 'NON-CORE SUBJECTS') + '</td></tr>' + noncore.map(row).join('');
                    function sumBy(fn) { var t = 0, f = false; subjects.forEach(function (x) { var v = fn(x); if (v !== null && v !== undefined && v !== '' && !isNaN(Number(v))) { t += Number(v); f = true; } }); return f ? t : null; }
                    var totals = { test_max: sumBy(function (x) { return get(x, ['test_max', 'max_test', 'maxima.test', 'max.test']); }), exam_max: sumBy(function (x) { return get(x, ['exam_max', 'max_exam', 'maxima.exam', 'max.exam']); }), total_max: sumBy(function (x) { return get(x, ['total_max', 'max_total', 'maxima.total', 'max.total']); }) };
                    totals.annual_test = sumBy(function (x) { return get(x, ['annual_test', 'annual.test']); }); totals.annual_exam = sumBy(function (x) { return get(x, ['annual_exam', 'annual.exam']); }); totals.annual_total_marks = sumBy(function (x) { return get(x, ['annual_total_marks', 'annual.total']); }); if (totals.annual_total_marks == null) totals.annual_total_marks = summary.total_marks;
                    if (totals.total_max == null) totals.total_max = summary.max_marks; var totalCells = '<td>TOTAL</td>' + td(num(totals.test_max)) + td(num(totals.exam_max)) + td(num(totals.total_max));
                    var termsInfo = (report && report.terms) || {};
                    for (var t = 1; t <= 3; t++) { (function (t) { var ti = termsInfo[t] || termsInfo['term' + t] || {}; totalCells += td(num(sumBy(function (x) { return termVal(x, t, 'test'); }))) + td(num(sumBy(function (x) { return termVal(x, t, 'exam'); }))) + td(num(sumBy(function (x) { return termVal(x, t, 'total'); }))) + td(ti.percentage == null ? '—' : num(ti.percentage) + '%'); })(t); }
                    totalCells += td(num(totals.annual_test)) + td(num(totals.annual_exam)) + td(num(totals.annual_total_marks)) + td(summary.average == null ? '—' : num(summary.average) + '%') + td(gradeChip(summary.grade)); if (!nursery) totalCells += td('—');
                    rows += '<tr class="summary-row total-row">' + totalCells + '</tr>';
                    var body = root.querySelector('#annual-subject-rows'); if (body) body.innerHTML = rows;
                    // Populate the annual percentage and position cells from the live summary; no preview totals are reused.
                    var rank = summary.rank_text ? summary.rank_text : summary.rank == null ? '—' : summary.rank + ' of ' + (summary.class_size || data.class_size || '—');
                    var annualPct = summary.average == null ? '—' : num(summary.average) + '%';
                    var summaryRows = root.querySelectorAll('.perf-table tbody tr.summary-row');
                    // The source canvas has dedicated summary rows; add live values in a compact row below the totals.
                    if (body) {

                        var blankGroups =
                            '<td colspan="4"></td>' +
                            '<td colspan="4"></td>' +
                            '<td colspan="4"></td>' +
                            '<td colspan="5"></td>' +
                            (nursery ? '' : '<td></td>');

                        function termCell(n, kind) {
                            var ti = termsInfo[n] || termsInfo['term' + n] || {}, v = '';
                            if (kind === 'pct') v = ti.percentage == null ? '—' : num(ti.percentage) + '%';
                            else v = ti.rank_text ? ti.rank_text : ti.rank == null ? '—' : ti.rank + ' of ' + (ti.class_size || '—');
                            return '<td colspan="4" style="font-weight:700;text-align:center">' + esc(v) + '</td>';
                        }
                        var rowStyle = ' style="height:22px;background:#F5E7BD"';
                        var signatureStyle = ' style="height:22px;background:#F5E7BD"';

                        var stats =
                            // Percentage
                            '<tr class="subject-row"' + rowStyle + '>' +
                            '<td colspan="4" style="font-weight:800;text-align:center">PERCENTAGE</td>' +
                            termCell(1, 'pct') + termCell(2, 'pct') + termCell(3, 'pct') +
                            '<td colspan="5" style="font-weight:800;text-align:center">' +
                            annualPct +
                            '</td>' +
                            (nursery ? '' : '<td></td>') +
                            '</tr>' +

                            // Position
                            '<tr class="subject-row"' + rowStyle + '>' +
                            '<td colspan="4" style="font-weight:800;text-align:center">POSITION</td>' +
                            termCell(1, 'pos') + termCell(2, 'pos') + termCell(3, 'pos') +
                            '<td colspan="5" style="font-weight:800;text-align:center">' +
                            esc(rank) +
                            '</td>' +
                            (nursery ? '' : '<td></td>') +
                            '</tr>' +

                            // Class Teacher's Remarks and Signature
                            '<tr class="subject-row signature-row"' + rowStyle + '>' +
                            '<td colspan="4" style="font-weight:800;text-align:center;white-space:nowrap;font-size:8px">' +
                            (nursery
                                ? "REMARQUES ET SIGNATURE DE L’ENSEIGNANT(E)"
                                : "CLASS TEACHER'S REMARKS AND SIGNATURE") +
                            '</td>' +
                            blankGroups +
                            '</tr>' +

                            // Parent's Signature
                            '<tr class="subject-row signature-row"' + rowStyle + '>' +
                            '<td colspan="4" style="font-weight:800;text-align:center;white-space:nowrap">' +
                            (nursery
                                ? "SIGNATURE DU PARENT"
                                : "PARENT'S SIGNATURE") +
                            '</td>' +
                            blankGroups +
                            '</tr>';

                        body.insertAdjacentHTML('beforeend', stats);

                    }
                    var firstDecision = get(data, ['first_decision', 'decisions.first', 'promotion.first_decision']);
                    if (firstDecision) { var firstCard = root.querySelector('.first-decision-card'); if (firstCard) { var firstChecks = firstCard.querySelectorAll('input[type=checkbox]'); var decisionValues = ['promoted', 'second_sitting', 'repeated', 'discontinued', 'promoted_elsewhere', 'repeated_elsewhere']; firstChecks.forEach(function (c, i) { c.checked = String(firstDecision).toLowerCase().replace(/[ -]/g, '_') === decisionValues[i]; }); } }
                    var finalDecision = get(data, ['final_decision', 'decisions.final', 'promotion.final_decision']);
                    if (finalDecision) { var finalCard = root.querySelector('.final-decision-card'); if (finalCard) { var checks = finalCard.querySelectorAll('input[type=checkbox]'); var values = ['promoted', 'second_sitting', 'repeated', 'discontinued', 'promoted_elsewhere', 'repeated_elsewhere']; checks.forEach(function (c, i) { c.checked = String(finalDecision).toLowerCase().replace(/[ -]/g, '_') === values[i]; }); } }
                }
                
 return populateAnnualCanvas; };
  const FILL = { term: makeTerm(), midterm: makeMid(), annual: makeAnnual() };
  const ELF = window.ELF = window.ELF || {};

  // ───────────── everything below is written for the school system ─────────────
  const esc2 = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // 1st / 2nd / 3rd / 11th in English; 1er / 2e in French (nursery cards are always French)
  function ordinal(r, lang) {
    if (r == null) return '—';
    if (lang === 'fr') return r === 1 ? '1er' : r + 'e';
    const a = r % 100, b = r % 10;
    return r + (a >= 11 && a <= 13 ? 'th' : b === 1 ? 'st' : b === 2 ? 'nd' : b === 3 ? 'rd' : 'th');
  }
  const position = (r, n, lang) => (r == null ? null : ordinal(r, lang) + ' ' + (lang === 'fr' ? 'sur' : 'of') + ' ' + n);
  const gradeOf = (scale, pct) => {
    if (pct == null) return null;
    for (const s of scale || []) if (Number(pct) >= Number(s.min)) return s.grade;
    return scale && scale.length ? scale[scale.length - 1].grade : null;
  };
  const has = v => v != null && v !== '';
  const sum = (arr, f) => { let t = 0, any = false; arr.forEach(x => { const v = f(x); if (has(v)) { t += Number(v); any = true; } }); return any ? t : null; };

  // Turn one learner of a _register result into the data the card layout reads.
  function dataFor(kind, reg, L, ctx) {
    const m = reg.meta, lang = m.lang, sc = m.scale || [], g = p => gradeOf(sc, p);
    const termNo = String((ctx && ctx.termNumber) || (String(m.term_name || '').match(/\d+/) || [1])[0]);
    const d = {
      student: { name: L.name, student_code: L.code },
      class_name: m.class_name, academic_year: m.year_name,
      school: ctx.school || {}, headmaster: ctx.headmaster || '',
      published_at: new Date().toISOString(), class_size: reg.class_size
    };
    const cells = L.cells || {};
    if (kind === 'annual') {
      const subs = reg.subjects.map(s => {
        const c = cells[s.id] || {}, a = c.annual || {}, t = c.t || {}, terms = {};
        Object.keys(t).forEach(n => { terms[n] = { test: t[n].test, exam: t[n].exam, total: t[n].total, grade: g(t[n].pct) }; });
        return {
          name: s.name, group: s.is_core ? 'core' : 'noncore', test_max: s.test_max, exam_max: s.exam_max,
          total_max: (Number(s.test_max) || 0) + (Number(s.exam_max) || 0), terms,
          annual: { test: a.test, exam: a.exam, total: a.total, percentage: a.pct, grade: g(a.pct) }, grade: g(a.pct)
        };
      });
      const termInfo = {};
      Object.keys(L.terms || {}).forEach(n => {
        const x = L.terms[n];
        termInfo[n] = { total: x.total, max: x.max, percentage: x.pct, rank: x.rank, class_size: x.size, rank_text: position(x.rank, x.size, lang) };
      });
      d.report = { subjects: subs, terms: termInfo };
      d.summary = { total_marks: L.total, max_marks: L.max, average: L.pct, grade: L.grade, rank: L.rank, class_size: L.class_size, rank_text: position(L.rank, L.class_size, lang) };
      // the two decision boxes: filled from the promotion rules and the second sitting
      const dc = (ctx.decisions || {})[L.code];
      if (dc) { if (dc.first) d.first_decision = dc.first; if (dc.final) d.final_decision = dc.final; }
      return d;
    }
    if (kind === 'term') {
      const subs = reg.subjects.map(s => {
        const c = cells[s.id] || null;
        return {
          name: s.name, group: s.is_core ? 'core' : 'noncore', test_max: s.test_max, exam_max: s.exam_max,
          total_max: (Number(s.test_max) || 0) + (Number(s.exam_max) || 0),
          test: c ? c.test : null, exam: c ? c.exam : null, mark: c ? c.total : null, percent: c ? c.pct : null, grade: c ? g(c.pct) : null
        };
      });
      d.term = termNo; d.term_number = termNo;
      d.report = { subjects: subs };
      d.summary = {
        total_test: sum(subs, x => x.test), total_exam: sum(subs, x => x.exam),
        max_test: sum(subs, x => (has(x.test) ? x.test_max : null)), max_exam: sum(subs, x => (has(x.exam) ? x.exam_max : null)),
        total_marks: L.total, max_marks: L.max, average: L.pct, grade: L.grade, rank: L.rank, class_size: reg.class_size,
        rank_text: position(L.rank, reg.class_size, lang)
      };
      return d;
    }
    // midterm and welcoming share one layout: one mark per core subject
    const subs = reg.subjects.map(s => {
      const c = cells[s.id] || null;
      return { name: s.name, max: s.max, mark: c ? c.mark : null, percentage: c ? c.pct : null, grade: c ? g(c.pct) : null };
    });
    d.term = termNo; d.term_number = termNo;
    d.report = { subjects: subs };
    d.summary = { total_marks: L.total, max_marks: L.max, average: L.pct, grade: L.grade, rank: L.rank, class_size: reg.class_size, rank_text: position(L.rank, reg.class_size, lang) };
    return d;
  }

  const layoutOf = kind => (kind === 'annual' ? 'annual' : kind === 'term' ? 'term' : 'midterm');

  // The card as a DOM element. opt.qr = a picture (data URL) for the QR box.
  function build(kind, data, opt) {
    const k = layoutOf(kind);
    const wrap = document.createElement('div');
    wrap.className = 'rc-sheet ' + (k === 'annual' ? 'rc-annual' : 'rc-term');
    const box = document.createElement('div');
    box.className = 'preview-box'; box.id = 'report-preview';
    box.innerHTML = TPL[k];
    wrap.appendChild(box);
    FILL[k](data, box);
    if (kind === 'welcoming') {
      const t = box.querySelector('[data-fill="main-title"] [data-lang="en"]'); if (t) t.textContent = 'WELCOMING TEST REPORT CARD';
    }
    const q = box.querySelector('#qr-container');
    if (q && opt && opt.qr) { q.textContent = ''; const im = document.createElement('img'); im.src = opt.qr; im.alt = 'QR code'; im.style.cssText = 'width:100%;height:100%;display:block'; q.appendChild(im); }
    return wrap;
  }

  // QR codes: qrcodejs is loaded from cdnjs the first time a card needs one.
  function loadQr() {
    if (window.QRCode) return Promise.resolve(true);
    if (loadQr.p) return loadQr.p;
    loadQr.p = new Promise(res => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
      s.onload = () => res(!!window.QRCode); s.onerror = () => { loadQr.p = null; res(false); };
      document.head.appendChild(s);
    });
    return loadQr.p;
  }
  const qrCache = new Map();
  function qrPicture(text) {
    if (qrCache.has(text)) return Promise.resolve(qrCache.get(text));
    return new Promise(res => {
      const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(d);
      try { new window.QRCode(d, { text, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { d.remove(); return res(null); }
      let n = 0;
      const t = setInterval(() => {
        const im = d.querySelector('img'), cv = d.querySelector('canvas');
        let src = im && /^data:/.test(im.src || '') ? im.src : null;
        if (!src && cv) { try { src = cv.toDataURL('image/png'); } catch (e) { /* ignore */ } }
        if (src || ++n > 30) { clearInterval(t); d.remove(); if (src) qrCache.set(text, src); res(src || null); }
      }, 25);
    });
  }
  async function qrFor(ctx, code) {
    const tok = ctx && ctx.tokens && ctx.tokens[code];
    if (!tok) return null;
    if (!(await loadQr())) return null;
    return qrPicture(String(ctx.portalUrl || '').replace(/\/+$/, '') + '/?t=' + tok);
  }

  // Show a card scaled to the width of its container (phones included). Returns a function that refits it.
  function mount(host, sheet) {
    host.replaceChildren();
    const frame = document.createElement('div'); frame.className = 'rc-frame';
    frame.appendChild(sheet); host.appendChild(frame);
    const box = sheet.firstElementChild;
    const apply = () => {
      sheet.style.transform = 'none';
      const w = box.offsetWidth, h = box.offsetHeight, avail = host.clientWidth || w;
      const s = Math.min(1, avail / w);
      sheet.style.transformOrigin = 'top left'; sheet.style.transform = s < 1 ? 'scale(' + s + ')' : 'none';
      frame.style.width = Math.round(w * s) + 'px'; frame.style.height = Math.round(h * s) + 'px';
    };
    apply();
    if (window.ResizeObserver) { const ro = new ResizeObserver(apply); ro.observe(host); frame._ro = ro; }
    return apply;
  }

  // The whole print document: one card per page, A4 (annual: landscape).
  function printHtml(kind, items, title) {
    const annual = kind === 'annual';
    const css = annual ? 'report-annual.css' : 'report-term.css';
    const W = annual ? '297mm' : '210mm', H = annual ? '210mm' : '297mm';
    const pages = items.map(it => '<div class="rc-pg">' + build(kind, it.data, { qr: it.qr }).outerHTML + '</div>').join('');
    return '<!doctype html><html><head><meta charset="utf-8"><base href="' + esc2(document.baseURI) + '"><title>' + esc2(title || 'Report cards') + '</title>' +
      '<link rel="stylesheet" href="css/print/' + css + '"><style>' +
      '@page{size:A4 ' + (annual ? 'landscape' : 'portrait') + ';margin:0}' +
      'html,body{margin:0!important;padding:0!important;background:#fff!important;display:block!important;height:auto!important;overflow:visible!important}' +
      '.rc-pg{width:' + W + ';height:' + H + ';overflow:hidden;break-after:page;page-break-after:always;box-sizing:border-box}' +
      '.rc-pg:last-child{break-after:auto;page-break-after:auto}' +
      '.rc-sheet .preview-box{margin:0!important;box-shadow:none!important;border-radius:0!important;transform:none!important}' +
      '*{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}' +
      '</style></head><body>' + pages + '</body></html>';
  }

  function print(kind, items, title) {
    return new Promise((resolve, reject) => {
      const fr = document.createElement('iframe');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
      fr.onload = async () => {
        try {
          const doc = fr.contentDocument;
          await Promise.all(Array.from(doc.images).map(im => (im.complete ? Promise.resolve() : new Promise(r => { im.onload = im.onerror = r; }))));
          fr.contentWindow.focus(); fr.contentWindow.print(); resolve();
        } catch (e) { reject(e); }
        setTimeout(() => fr.remove(), 60000);
      };
      fr.srcdoc = printHtml(kind, items, title);
      document.body.appendChild(fr);
    });
  }


  // ───────────── Download as a PDF file ─────────────
  // Each card is drawn exactly as it prints (same document, same CSS), photographed at about 240 dpi and placed on its own A4 page.
  // pdf-lib is kept in js/vendor (works offline). html2canvas comes from cdnjs the first time it is needed.
  const H2C_URL = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  function loadScriptOnce(key, src, test) {
    loadScriptOnce.m = loadScriptOnce.m || {};
    if (test()) return Promise.resolve(true);
    if (loadScriptOnce.m[key]) return loadScriptOnce.m[key];
    return (loadScriptOnce.m[key] = new Promise(res => {
      const sc = document.createElement('script'); sc.src = src; sc.async = true;
      sc.onload = () => res(test()); sc.onerror = () => { delete loadScriptOnce.m[key]; res(false); };
      document.head.appendChild(sc);
    }));
  }
  const fileSafe = t => String(t || 'Report cards').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const tick = () => new Promise(r => setTimeout(r, 0));

  async function download(kind, items, title, fileName, onProgress) {
    const okPdf = await loadScriptOnce('pdflib', 'js/vendor/pdf-lib.min.js', () => !!window.PDFLib);
    if (!okPdf) throw new Error('The PDF tool could not be loaded. Check that js/vendor/pdf-lib.min.js is uploaded.');
    const okH2c = await loadScriptOnce('h2c', H2C_URL, () => typeof window.html2canvas === 'function');
    if (!okH2c) throw new Error('The picture tool (html2canvas) could not be loaded. Check the internet connection, or use Print and choose Save as PDF.');
    const annual = kind === 'annual';
    const PX_W = Math.ceil((annual ? 297 : 210) * 96 / 25.4), PX_H = Math.ceil((annual ? 210 : 297) * 96 / 25.4);
    const PT_W = annual ? 841.89 : 595.28, PT_H = annual ? 595.28 : 841.89;
    const fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true');
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;border:0;width:' + PX_W + 'px;height:' + PX_H + 'px;background:#fff';
    try {
      await new Promise((resolve, reject) => { fr.onload = resolve; fr.onerror = reject; fr.srcdoc = printHtml(kind, items, title); document.body.appendChild(fr); });
      const doc = fr.contentDocument;
      await Promise.all(Array.from(doc.images).map(im => (im.complete ? Promise.resolve() : new Promise(r => { im.onload = im.onerror = r; }))));
      try { if (doc.fonts && doc.fonts.ready) await doc.fonts.ready; } catch (e) { /* fonts are optional */ }
      const pages = Array.from(doc.querySelectorAll('.rc-pg'));
      if (!pages.length) throw new Error('There is nothing to download.');
      const { PDFDocument } = window.PDFLib;
      const pdf = await PDFDocument.create();
      pdf.setTitle(title || 'Report cards'); pdf.setAuthor('Ecole La Fontaine'); pdf.setProducer('La Fontaine school system'); pdf.setCreationDate(new Date());
      for (let i = 0; i < pages.length; i++) {
        if (onProgress) onProgress(i + 1, pages.length);
        await tick();
        const canvas = await window.html2canvas(pages[i], { scale: 2.5, useCORS: true, backgroundColor: '#ffffff', logging: false, width: PX_W, height: PX_H, windowWidth: PX_W, windowHeight: PX_H, scrollX: 0, scrollY: 0 });
        const jpg = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.9));
        const img = await pdf.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
        const pg = pdf.addPage([PT_W, PT_H]);
        pg.drawImage(img, { x: 0, y: 0, width: PT_W, height: PT_H });
        canvas.width = canvas.height = 0;   // give the memory back at once
      }
      if (onProgress) onProgress(pages.length, pages.length, 'saving');
      const bytes = await pdf.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = fileSafe(fileName || title) + '.pdf';
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      return { pages: pages.length, bytes: bytes.length, name: a.download };
    } finally { fr.remove(); }
  }

  ELF.reportCard = { ordinal, position, gradeOf, dataFor, build, mount, qrFor, loadQr, printHtml, print, download };
})();
