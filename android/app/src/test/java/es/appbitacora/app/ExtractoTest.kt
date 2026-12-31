package es.appbitacora.app

import es.appbitacora.app.nucleo.ErrorExtracto
import es.appbitacora.app.nucleo.LectorExtracto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.nio.charset.Charset
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class ExtractoTest {
    private fun libro(vararg partes: Pair<String, String>): ByteArray {
        val b = ByteArrayOutputStream()
        ZipOutputStream(b).use { z -> partes.forEach { (n, t) -> z.putNextEntry(ZipEntry(n)); z.write(t.toByteArray()); z.closeEntry() } }
        return b.toByteArray()
    }

    private val portada = "<worksheet><sheetData><row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>portada</t></is></c></row></sheetData></worksheet>"
    private val movimientos = """<?xml version="1.0"?><x:worksheet xmlns:x="a"><x:sheetData>
        <x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="B1" t="s"><x:v>1</x:v></x:c><x:c r="D1" t="inlineStr"><x:is><x:t>Importe</x:t></x:is></x:c></x:row>
        <x:row r="2"/>
        <x:row r="3"><x:c r="A3" s="1"><x:v>46387</x:v></x:c><x:c r="B3" t="s"><x:v>2</x:v></x:c><x:c r="D3" s="0"><x:v>-12.5</x:v></x:c></x:row>
        <x:row r="4"><x:c r="A4" s="2"><x:v>46386.75</x:v></x:c><x:c r="AA4"><x:v>7</x:v></x:c></x:row></x:sheetData></x:worksheet>"""
    private val textos = "<sst><si><t>Fecha</t></si><si><r><t>Con</t></r><r><t>cepto</t></r><rPh><t>no</t></rPh></si><si><t>Café &amp; té</t></si></sst>"
    private val estilos = "<styleSheet><numFmts><numFmt numFmtId=\"170\" formatCode=\"dd/mm/yyyy\"/></numFmts><cellStyleXfs><xf numFmtId=\"14\"/></cellStyleXfs><cellXfs><xf numFmtId=\"0\"/><xf numFmtId=\"14\"/><xf numFmtId=\"170\"/></cellXfs></styleSheet>"
    private fun indice(fecha1904: String = "") = "<workbook xmlns:r=\"b\"><workbookPr $fecha1904/><sheets><sheet name=\"p\" r:id=\"r1\"/><sheet name=\"m\" r:id=\"r2\"/></sheets></workbook>"
    private val relaciones = "<Relationships><Relationship Id=\"r1\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"r2\" Target=\"/xl/worksheets/sheet2.xml\"/></Relationships>"
    private fun completo(extra: String = "") = libro("xl/workbook.xml" to indice(extra), "xl/_rels/workbook.xml.rels" to relaciones, "xl/styles.xml" to estilos, "xl/sharedStrings.xml" to textos,
        "xl/worksheets/sheet1.xml" to portada, "xl/worksheets/sheet2.xml" to movimientos, "docProps/app.xml" to "<a/>")

    @Test
    fun excel() {
        val f = LectorExtracto.excel(completo())
        assertEquals(3, f.size)
        assertTrue(f.all { it.size == 27 })
        assertEquals(listOf("Fecha", "Concepto", "", "Importe"), f[0].take(4))
        assertEquals(listOf("2026-12-31", "Café & té", "", "-12.5"), f[1].take(4))
        assertEquals("2026-12-30", f[2][0])
        assertEquals("7", f[2][26])
        assertEquals("2031-01-01", LectorExtracto.excel(completo("date1904=\"1\""))[1][0])
        assertTrue(LectorExtracto.leer(completo()).startsWith("[[\"Fecha\",\"Concepto\",\"\",\"Importe\""))
        // Sin índice, por el nombre de las hojas.
        assertEquals("2026-12-31", LectorExtracto.excel(libro("xl/styles.xml" to estilos, "xl/sharedStrings.xml" to textos, "xl/worksheets/sheet10.xml" to portada, "xl/worksheets/sheet2.xml" to movimientos))[1][0])
    }

    @Test
    fun loQueNoVale() {
        assertThrows(ErrorExtracto::class.java) { LectorExtracto.leer(byteArrayOf(0xD0.toByte(), 0xCF.toByte(), 0x11, 0xE0.toByte(), 1)) }
        assertThrows(ErrorExtracto::class.java) { LectorExtracto.leer(libro("otra.xml" to "<a/>")) }
        assertThrows(ErrorExtracto::class.java) { LectorExtracto.leer(completo().copyOf(200)) }
        assertThrows(ErrorExtracto::class.java) { LectorExtracto.leer(libro("xl/worksheets/sheet1.xml" to "<worksheet><sheetData><row>")) }
        assertThrows(ErrorExtracto::class.java) { LectorExtracto.leer(libro("xl/worksheets/sheet1.xml" to "<w><row><c r=\"ZZZ1\"><v>1</v></c></row></w>")) }
        // Un archivo pequeño que se descomprime en uno enorme.
        assertThrows(ErrorExtracto::class.java) { LectorExtracto.leer(libro("xl/worksheets/sheet1.xml" to " ".repeat(21 shl 20))) }
    }

    @Test
    fun textos() {
        val t = "Fecha;Concepto;Importe\n1/12/2026;Peñón;-3,20 €"
        for (d in listOf(t.toByteArray(), t.toByteArray(Charset.forName("windows-1252")), t.toByteArray(Charsets.UTF_16LE), byteArrayOf(-1, -2) + t.toByteArray(Charsets.UTF_16LE), byteArrayOf(-2, -1) + t.toByteArray(Charsets.UTF_16BE)))
            assertEquals(t, LectorExtracto.leer(d))
    }
}
