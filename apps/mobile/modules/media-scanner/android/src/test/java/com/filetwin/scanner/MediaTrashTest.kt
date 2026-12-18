package com.filetwin.scanner

import org.junit.Assert.assertEquals
import org.junit.Test

class MediaTrashTest {
  @Test
  fun showsTheNameAFileHadBeforeTheTrash() {
    assertEquals("IMG_1.jpg", MediaTrash.nameOf(".trashed-1767225600-IMG_1.jpg"))
    assertEquals(".trashed-x.jpg", MediaTrash.nameOf(".trashed-x.jpg"))
    assertEquals("photo.jpg", MediaTrash.nameOf("photo.jpg"))
  }
}
