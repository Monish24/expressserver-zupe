import { Column, Entity, PrimaryColumn } from 'typeorm';

/** One saved song. Two people can save the same song, so the key is both columns. */
@Entity('library_songs')
export class LibrarySong {
  @PrimaryColumn({ type: 'varchar', length: 36 })
  uid: string;

  @PrimaryColumn({ type: 'varchar', length: 100 })
  trackId: string;

  @Column({ type: 'datetime' })
  savedAt: Date;
}
