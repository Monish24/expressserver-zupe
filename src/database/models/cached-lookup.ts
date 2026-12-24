import { Column, Entity, PrimaryColumn } from 'typeorm';
import { config } from '../../config';

/** Answers from the music services, kept for a while so we ask them less often. */
@Entity('cached_lookups')
export class CachedLookup {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  key: string;

  // MySQL's "text" stops at 64 KB, which a long album can pass.
  @Column({ type: config.mysqlUrl && !config.demo ? 'longtext' : 'text' })
  value: string;

  @Column({ type: 'datetime' })
  expiresAt: Date;
}
