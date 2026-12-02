/*
 * Copyright © 2024, Kanton Bern
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *     * Redistributions of source code must retain the above copyright
 *       notice, this list of conditions and the following disclaimer.
 *     * Redistributions in binary form must reproduce the above copyright
 *       notice, this list of conditions and the following disclaimer in the
 *       documentation and/or other materials provided with the distribution.
 *     * Neither the name of the <organization> nor the
 *       names of its contributors may be used to endorse or promote products
 *       derived from this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL <COPYRIGHT HOLDER> BE LIABLE FOR ANY
 * DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
 * ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */
package ch.bedag.dap.hellodata.portal.superset.pdfexport;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/** The chart guard must run before any screenshot is requested from Superset. */
@ExtendWith(MockitoExtension.class)
class PdfExportServiceTest {

    @Mock
    private ChartAccessGuard chartAccessGuard;
    @Mock
    private ScreenshotClient screenshotClient;
    @Mock
    private PdfRenderer pdfRenderer;
    @InjectMocks
    private PdfExportService pdfExportService;

    @Test
    void exportCustom_guardsEveryDistinctChartOfTheLayout_andRendersNothingWhenDenied() {
        PdfLayoutRequest request = new PdfLayoutRequest("bd01", 7, "Report", "portrait", List.of(
                chart(10L, 0), chart(99L, 2), chart(10L, 4),
                new PdfLayoutRequest.Item("markdown", null, "# Title", null, 0, 6, 2, 1, "md")), false);
        willThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).given(chartAccessGuard).assertMayRenderCharts("bd01", 7, List.of(10L, 99L));

        assertThatThrownBy(() -> pdfExportService.exportCustom(request)).isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(screenshotClient, pdfRenderer);
    }

    @Test
    void chartPreview_guardsTheRequestedChart_andTakesNoScreenshotWhenDenied() {
        willThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).given(chartAccessGuard).assertMayRenderCharts("bd01", 7, List.of(99L));

        assertThatThrownBy(() -> pdfExportService.chartPreview("bd01", 7, 99L, 2, 2, "portrait", false)).isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(screenshotClient);
    }

    @Test
    void exportCustom_withoutItems_stillChecksDashboardAccess() {
        PdfLayoutRequest request = new PdfLayoutRequest("bd01", 7, "Report", "portrait", null, false);

        assertThatThrownBy(() -> pdfExportService.exportCustom(request)).isInstanceOf(IllegalStateException.class);
        verify(chartAccessGuard).assertMayRenderCharts("bd01", 7, List.of());
    }

    private static PdfLayoutRequest.Item chart(Long chartId, int y) {
        return new PdfLayoutRequest.Item("chart", chartId, null, null, 0, y, 2, 2, "chart " + chartId);
    }
}
